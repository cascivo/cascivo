//! The MVU runtime: a pure, clock-injected [`Runtime`] plus the thin terminal loop [`run`].
//!
//! Time is a `Duration` since an arbitrary start the caller chooses (the loop uses
//! `Instant::elapsed`), so tick behaviour is deterministic in tests.

use std::sync::mpsc;
use std::time::{Duration, Instant};

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{
    self, Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers, MouseButton, MouseEvent,
    MouseEventKind,
};
use ratatui::layout::Rect;
use ratatui::style::{Color, Style};
use ratatui::widgets::{Paragraph, Widget as _, Wrap};

use crate::app::{App, Cmd, Task};
use crate::error::TuiError;
use crate::events::{Hit, Mouse};
use crate::focus::Focus;
use crate::help::help_sections;
use crate::keys::{Chord, Dispatch, Keymap, Route, route};
use crate::layout::render_with;
use crate::node::{Node, Placement, col};
use crate::theme::{ColorDepth, Theme};
use crate::widgets::{keymap_help, which_key};

/// Longest `Msg` -> `update` -> `Msg` chain before the runtime stops and shows an error.
pub const MAX_CHAIN: usize = 64;

/// What one event or tick did.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct StepOut {
    /// The screen may have changed.
    pub redraw: bool,
    /// The app asked to quit (or `ctrl+c`).
    pub quit: bool,
}

/// A focus move requested by a [`Cmd`], applied once the next view has built the ring.
#[derive(Debug, Clone, PartialEq, Eq)]
enum FocusReq {
    Id(String),
    Next,
    Prev,
}

/// Options for [`run_with`]. The terminal features are opt-in and switched off again on
/// every exit path (a panic included).
#[derive(Debug, Clone, Default)]
pub struct RunOptions {
    /// Theme name; falls back to `CASCIVO_THEME`, then the default theme.
    pub theme: Option<String>,
    /// Redraw at least this often even with no event (default: only on events and ticks).
    pub tick_rate: Option<Duration>,
    /// Capture the mouse (click, wheel, drag, hover; see [`events`](crate::events)). The
    /// terminal's own text selection then needs Shift (in most terminals).
    pub mouse: bool,
    /// Bracketed paste: a paste arrives as one event (text owner, then
    /// [`App::paste`]) instead of a burst of key presses that could trigger bindings.
    pub paste: bool,
    /// Report terminal focus in/out to [`App::terminal_focus`].
    pub focus_events: bool,
    /// Kitty keyboard protocol (disambiguated escape codes: `ctrl+i` ≠ Tab, Esc without a
    /// delay), where the terminal supports it; ignored elsewhere.
    pub kitty_keyboard: bool,
}

/// What the event loop receives: a terminal event or a message from a [`Waker`] or task.
pub(crate) enum Incoming<M> {
    Event(Event),
    Msg(M),
    Fail(std::io::Error),
}

/// Sends messages into a running app from anywhere (other threads included, when the
/// message is `Send`). Handed to [`App::connect`]; clones share the loop. Each message runs
/// through `update`; messages that arrive together are drawn once.
pub struct Waker<M> {
    tx: mpsc::Sender<Incoming<M>>,
}

impl<M> Clone for Waker<M> {
    fn clone(&self) -> Self {
        Self {
            tx: self.tx.clone(),
        }
    }
}

impl<M> std::fmt::Debug for Waker<M> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Waker")
    }
}

impl<M> Waker<M> {
    /// Queues a terminal event, as the input thread does (test driver).
    pub(crate) fn send_event(&self, ev: Event) -> bool {
        self.tx.send(Incoming::Event(ev)).is_ok()
    }

    /// Delivers `msg` to `update`; `false` once the loop has ended.
    pub fn send(&self, msg: M) -> bool {
        self.tx.send(Incoming::Msg(msg)).is_ok()
    }
}

/// A waker and the receiving end the loop drains.
pub(crate) fn channel<M>() -> (Waker<M>, mpsc::Receiver<Incoming<M>>) {
    let (tx, rx) = mpsc::channel();
    (Waker { tx }, rx)
}

/// Feeds one incoming item to the runtime.
pub(crate) fn feed<A: App>(rt: &mut Runtime<A>, inc: Incoming<A::Msg>, now: Duration) -> StepOut {
    match inc {
        Incoming::Event(e) => rt.step(e, now),
        Incoming::Msg(m) => rt.apply(Cmd::Msg(m), now),
        Incoming::Fail(_) => StepOut::default(),
    }
}

/// Applies `first` and everything already queued behind it, then the ticks due, and reports
/// whether the screen needs one draw. Shared by the real loop and [`TestApp`](crate::TestApp)
/// so tests exercise the coalescing the terminal gets. `now` is read afresh per item.
///
/// # Errors
/// The input thread's I/O failure, when one is queued.
pub(crate) fn drain<A: App>(
    rt: &mut Runtime<A>,
    first: Incoming<A::Msg>,
    rx: &mpsc::Receiver<Incoming<A::Msg>>,
    mut now: impl FnMut() -> Duration,
) -> Result<StepOut, std::io::Error> {
    let mut o = StepOut::default();
    let mut next = Some(first);
    while let Some(inc) = next.take() {
        if let Incoming::Fail(e) = inc {
            return Err(e);
        }
        let s = feed(rt, inc, now());
        o.redraw |= s.redraw;
        o.quit |= s.quit;
        if !o.quit {
            next = rx.try_recv().ok();
        }
    }
    let t = rt.poll_ticks(now());
    Ok(StepOut {
        redraw: o.redraw || t.redraw,
        quit: o.quit || t.quit,
    })
}

/// An [`App`] plus focus, theme and pending ticks; everything except the terminal.
///
/// Call [`start`](Self::start), then alternate [`draw`](Self::draw) and
/// [`step`](Self::step) / [`poll_ticks`](Self::poll_ticks). Focus moves over the ring of the
/// last [`draw`](Self::draw), so draw before the first key. If the view has a class error,
/// the keymap has a bad chord, or a message chain overran [`MAX_CHAIN`], `draw` paints a red
/// error panel and returns `Ok`; keys then go nowhere except `ctrl+c` and `q`, which quit.
pub struct Runtime<A: App> {
    app: A,
    focus: Focus,
    theme: Theme,
    size: (u16, u16),
    ring: Vec<String>,
    ticks: Vec<(Duration, A::Msg)>,
    focus_req: Vec<FocusReq>,
    tasks: Vec<Task<A::Msg>>,
    suspends: Vec<crate::app::Suspend>,
    fault: Option<String>,
    view_error: Option<TuiError>,
    quit: bool,
    hits: Vec<Hit>,
    cursor: Option<(u16, u16)>,
    pending: Vec<Chord>,
    hovered: Option<String>,
    capture: Option<String>,
    help: bool,
    term_focused: bool,
}

impl<A: App> Runtime<A> {
    /// A runtime for `app` at `cols` x `rows`.
    pub fn new(app: A, theme: Theme, cols: u16, rows: u16) -> Self {
        Self {
            app,
            focus: Focus::default(),
            theme,
            size: (cols, rows),
            ring: Vec::new(),
            ticks: Vec::new(),
            focus_req: Vec::new(),
            tasks: Vec::new(),
            suspends: Vec::new(),
            fault: None,
            view_error: None,
            quit: false,
            hits: Vec::new(),
            cursor: None,
            pending: Vec::new(),
            hovered: None,
            capture: None,
            help: false,
            term_focused: true,
        }
    }

    /// The hit map of the last [`draw`](Self::draw) (see [`events`](crate::events)).
    pub fn hits(&self) -> &[Hit] {
        &self.hits
    }

    /// Where the last draw asked for the hardware cursor
    /// ([`RenderCx::set_cursor`](crate::layout::RenderCx::set_cursor)); `None` hides it.
    pub fn cursor(&self) -> Option<(u16, u16)> {
        self.cursor
    }

    /// The chords of an unfinished key sequence (empty when none).
    pub fn pending_keys(&self) -> &[Chord] {
        &self.pending
    }

    /// The id of the node under the mouse pointer, as of the last mouse event.
    pub fn hovered(&self) -> Option<&str> {
        self.hovered.as_deref()
    }

    /// Whether the keymap help overlay is open ([`Cmd::ToggleHelp`]).
    pub fn help_open(&self) -> bool {
        self.help
    }

    /// Whether the terminal window has focus (true until a focus-out event arrives).
    pub fn terminal_focused(&self) -> bool {
        self.term_focused
    }

    /// The app.
    pub fn app(&self) -> &A {
        &self.app
    }

    /// The app, mutably.
    pub fn app_mut(&mut self) -> &mut A {
        &mut self.app
    }

    /// The focused id.
    pub fn focused(&self) -> Option<&str> {
        self.focus.current()
    }

    /// The theme.
    pub fn theme(&self) -> &Theme {
        &self.theme
    }

    /// Switches theme (takes effect on the next draw). Unlike the theme commands this does not
    /// call [`App::theme_changed`].
    pub fn set_theme(&mut self, theme: Theme) {
        self.theme = theme;
    }

    /// The last known size `(cols, rows)`.
    pub fn size(&self) -> (u16, u16) {
        self.size
    }

    /// Whether quit was requested.
    pub fn quit_requested(&self) -> bool {
        self.quit
    }

    /// The runtime fault (e.g. chain too deep), if any.
    pub fn fault(&self) -> Option<&str> {
        self.fault.as_deref()
    }

    /// The class or keymap error behind the last [`draw`](Self::draw)'s error panel, if any.
    ///
    /// `draw` paints the panel and returns `Ok`; test helpers use this to fail instead.
    pub fn view_error(&self) -> Option<&TuiError> {
        self.view_error.as_ref()
    }

    /// Takes the [`Cmd::Task`] closures queued since the last call. The caller runs each one
    /// (on a worker thread, or inline in tests) and feeds the result back with
    /// `apply(Cmd::Msg(result), now)`.
    pub fn take_tasks(&mut self) -> Vec<Task<A::Msg>> {
        std::mem::take(&mut self.tasks)
    }

    /// Takes the [`Cmd::Suspend`] closures queued since the last call. The caller runs each
    /// with the terminal handed over (see [`run`]); [`TestApp`](crate::TestApp) runs them inline.
    pub fn take_suspends(&mut self) -> Vec<crate::app::Suspend> {
        std::mem::take(&mut self.suspends)
    }

    /// Whether [`Cmd::Task`] closures are waiting to be taken.
    pub(crate) fn has_tasks(&self) -> bool {
        !self.tasks.is_empty()
    }

    /// Earliest pending tick deadline.
    pub fn next_deadline(&self) -> Option<Duration> {
        self.ticks.iter().map(|(d, _)| *d).min()
    }

    /// Runs [`App::theme_changed`] with the starting theme, then [`App::init`], at time `now`.
    pub fn start(&mut self, now: Duration) -> StepOut {
        let told = self.app.theme_changed(self.theme.name());
        let init = self.app.init();
        self.apply(Cmd::Batch(vec![told, init]), now)
    }

    /// Feeds one terminal event at time `now`.
    ///
    /// Only key presses count (Release and Repeat are ignored); a resize records the size and
    /// redraws; a paste goes to the text owner, the focused widget, then [`App::paste`]; a
    /// mouse event is routed by the hit map (see [`events`](crate::events)); focus in/out
    /// calls [`App::terminal_focus`].
    pub fn step(&mut self, ev: Event, now: Duration) -> StepOut {
        match ev {
            Event::Resize(w, h) => {
                self.size = (w, h);
                StepOut {
                    redraw: true,
                    quit: self.quit,
                }
            }
            Event::Key(k) if k.kind == KeyEventKind::Press => self.key(&k, now),
            Event::Paste(text) => self.paste(&text, now),
            Event::Mouse(m) => self.mouse(m, now),
            Event::FocusGained | Event::FocusLost => {
                let gained = matches!(ev, Event::FocusGained);
                self.term_focused = gained;
                let cmd = self.app.terminal_focus(gained);
                self.apply(cmd, now)
            }
            Event::Key(_) => self.idle(),
        }
    }

    fn idle(&self) -> StepOut {
        StepOut {
            redraw: false,
            quit: self.quit,
        }
    }

    /// Whether events must be ignored: a fault or a broken view/keymap shows the error panel.
    fn broken(&self, view: &Node<A::Msg>, keymap: &Keymap<A::Msg>) -> bool {
        self.fault.is_some() || view.style().is_err() || keymap.error().is_some()
    }

    fn paste(&mut self, text: &str, now: Duration) -> StepOut {
        self.pending.clear();
        let view = self.app.view();
        let keymap = self.app.keys();
        if self.help || self.broken(&view, &keymap) {
            return self.idle();
        }
        let focused = self.focus.current().and_then(|id| view.find(id));
        let r = Route {
            root: &view,
            focused,
            keymap: &keymap,
            pending: &[],
        };
        let owner = r.text_owner();
        if let Some(m) = owner.or(focused).and_then(|n| n.on_paste(text)) {
            return self.apply(Cmd::Msg(m), now);
        }
        if owner.is_some() {
            return self.type_into_owner(text, now);
        }
        match self.app.paste(text) {
            Some(m) => self.apply(Cmd::Msg(m), now),
            None => self.idle(),
        }
    }

    /// Feeds `text` to the text owner as typed chars (control chars dropped), one `update`
    /// and fresh view per char, because widgets hold a snapshot of the app's state.
    fn type_into_owner(&mut self, text: &str, now: Duration) -> StepOut {
        let mut out = self.idle();
        let none = Keymap::new();
        for ch in text.chars().filter(|c| !c.is_control()) {
            if self.quit {
                break;
            }
            let view = self.app.view();
            let focused = self.focus.current().and_then(|id| view.find(id));
            let r = Route {
                root: &view,
                focused,
                keymap: &none,
                pending: &[],
            };
            let key = KeyEvent::new(KeyCode::Char(ch), KeyModifiers::NONE);
            let Some(owner) = r.text_owner() else { break };
            if let Some(m) = owner.on_text_key(&key) {
                let o = self.apply(Cmd::Msg(m), now);
                out.redraw |= o.redraw;
                out.quit |= o.quit;
            }
        }
        out
    }

    fn mouse(&mut self, me: MouseEvent, now: Duration) -> StepOut {
        let view = self.app.view();
        if self.help || self.fault.is_some() || view.style().is_err() {
            return self.idle();
        }
        let modal = view.active_modal();
        let in_scope = |id: &str| modal.is_none_or(|m| m.find(id).is_some());
        let at = |r: Rect| r.contains(ratatui::layout::Position::new(me.column, me.row));
        let top = self
            .hits
            .iter()
            .rev()
            .find(|h| at(h.area) && in_scope(&h.id));
        let under = top.map(|h| h.id.clone());
        let under_item = top.and_then(|h| h.item);
        let mut redraw = false;
        if under != self.hovered {
            self.hovered.clone_from(&under);
            redraw = true;
        }
        let captured = match me.kind {
            MouseEventKind::Drag(_) | MouseEventKind::Up(_) => self.capture.clone(),
            _ => None,
        };
        let target = captured.or_else(|| under.clone());
        match me.kind {
            MouseEventKind::Down(_) => self.capture.clone_from(&under),
            MouseEventKind::Up(_) => self.capture = None,
            _ => {}
        }
        if me.kind == MouseEventKind::Down(MouseButton::Left)
            && let Some(id) = &target
            && self.ring.contains(id)
            && self.focus.current() != Some(id.as_str())
        {
            self.focus.set(id);
            redraw = true;
        }
        // A per-item hit belongs to the node the pointer is over; a captured drag elsewhere
        // carries no item.
        let item = under_item.filter(|_| target == under);
        let ev = |area: Rect| Mouse {
            kind: me.kind,
            column: me.column,
            row: me.row,
            modifiers: me.modifiers,
            area,
            item,
        };
        let inner = |id: &str| {
            self.hits
                .iter()
                .rev()
                .find(|h| h.id == id && h.item.is_none())
                .map(|h| h.inner)
        };
        let mut msg = None;
        if let Some(id) = &target {
            for node in modal.unwrap_or(&view).path(id).into_iter().rev() {
                let Some(area) = node.focus_id().and_then(inner) else {
                    continue;
                };
                msg = node.handle_mouse(&ev(area));
                if msg.is_some() {
                    break;
                }
            }
        } else if let Some(m) = modal {
            let area = m.focus_id().and_then(inner).unwrap_or_default();
            msg = m.handle_mouse(&ev(area));
        }
        let screen = Rect::new(0, 0, self.size.0, self.size.1);
        let msg = msg.or_else(|| self.app.mouse(&ev(screen), under.as_deref()));
        match msg {
            Some(m) => {
                let o = self.apply(Cmd::Msg(m), now);
                StepOut {
                    redraw: o.redraw || redraw,
                    quit: o.quit,
                }
            }
            None => StepOut {
                redraw,
                quit: self.quit,
            },
        }
    }

    /// Delivers every tick due at `now`, earliest first (ties in schedule order).
    pub fn poll_ticks(&mut self, now: Duration) -> StepOut {
        let mut due: Vec<(Duration, A::Msg)> = Vec::new();
        let mut i = 0;
        while i < self.ticks.len() {
            if self.ticks.get(i).is_some_and(|(d, _)| *d <= now) {
                due.push(self.ticks.remove(i));
            } else {
                i += 1;
            }
        }
        due.sort_by_key(|(d, _)| *d); // stable
        let cmds = due.into_iter().map(|(_, m)| Cmd::Msg(m)).collect();
        if self.quit {
            return StepOut {
                redraw: false,
                quit: true,
            };
        }
        self.apply(Cmd::Batch(cmds), now)
    }

    fn key(&mut self, k: &KeyEvent, now: Duration) -> StepOut {
        let ctrl_c = k.modifiers == KeyModifiers::CONTROL
            && matches!(k.code, event::KeyCode::Char('c' | 'C'));
        if ctrl_c {
            self.quit = true;
            return StepOut {
                redraw: false,
                quit: true,
            };
        }
        let view = self.app.view();
        let keymap = self.app.keys();
        if self.broken(&view, &keymap) {
            let q = k.modifiers.is_empty() && k.code == event::KeyCode::Char('q');
            self.quit |= q;
            return self.idle();
        }
        if self.help {
            let close = matches!(k.code, KeyCode::Esc | KeyCode::Char('?'));
            self.help &= !close;
            return StepOut {
                redraw: close,
                quit: self.quit,
            };
        }
        let focused = self.focus.current().and_then(|id| view.find(id));
        let d = route(
            k,
            &Route {
                root: &view,
                focused,
                keymap: &keymap,
                pending: &self.pending,
            },
        );
        let had_pending = !self.pending.is_empty();
        if matches!(d, Dispatch::Prefix) {
            self.pending.push(Chord::from_event(k));
            return StepOut {
                redraw: true,
                quit: self.quit,
            };
        }
        self.pending.clear();
        let mut out = match d {
            Dispatch::Msg(m) => self.apply(Cmd::Msg(m), now),
            Dispatch::FocusNext => {
                self.focus.next(&self.ring);
                StepOut {
                    redraw: true,
                    quit: self.quit,
                }
            }
            Dispatch::FocusPrev => {
                self.focus.prev(&self.ring);
                StepOut {
                    redraw: true,
                    quit: self.quit,
                }
            }
            Dispatch::Prefix | Dispatch::Unhandled => self.idle(),
        };
        out.redraw |= had_pending;
        out
    }

    /// Runs `cmd` to completion at time `now`.
    ///
    /// Depth-first and in order: a `Batch` runs its items in sequence, and the commands a
    /// `Msg` returns run before the next sibling. A chain deeper than [`MAX_CHAIN`] stops
    /// processing and sets [`fault`](Self::fault). `Quit` stops after the commands already
    /// reached; later siblings are dropped.
    pub fn apply(&mut self, cmd: Cmd<A::Msg>, now: Duration) -> StepOut {
        let mut stack = vec![(cmd, 0usize)];
        let mut redraw = false;
        while let Some((c, depth)) = stack.pop() {
            match c {
                Cmd::None => {}
                Cmd::Quit => {
                    self.quit = true;
                    break;
                }
                Cmd::Tick(d, m) => self.ticks.push((now + d, m)),
                Cmd::SetTheme(name) => match Theme::by_name(&name) {
                    Some(t) => {
                        redraw = true;
                        let next = self.switch_theme(t);
                        stack.push((next, depth + 1));
                    }
                    None => {
                        self.fault = Some(format!(
                            "unknown theme \"{name}\"; available: {}",
                            Theme::names().join(", ")
                        ));
                        break;
                    }
                },
                Cmd::NextTheme | Cmd::PrevTheme => {
                    let names = Theme::names();
                    let at = names.iter().position(|n| *n == self.theme.name());
                    let i = match (at, matches!(c, Cmd::NextTheme)) {
                        (Some(i), true) => (i + 1) % names.len(),
                        (Some(i), false) => (i + names.len() - 1) % names.len(),
                        (None, _) => 0,
                    };
                    if let Some(t) = names.get(i).and_then(|n| Theme::by_name(n)) {
                        redraw = true;
                        let next = self.switch_theme(t);
                        stack.push((next, depth + 1));
                    }
                }
                Cmd::Focus(id) => {
                    self.focus_req.push(FocusReq::Id(id));
                    redraw = true;
                }
                Cmd::FocusNext => {
                    self.focus_req.push(FocusReq::Next);
                    redraw = true;
                }
                Cmd::FocusPrev => {
                    self.focus_req.push(FocusReq::Prev);
                    redraw = true;
                }
                Cmd::Task(f) => self.tasks.push(f),
                Cmd::Suspend(f) => {
                    self.suspends.push(f);
                    redraw = true;
                }
                Cmd::ToggleHelp => {
                    self.help = !self.help;
                    self.pending.clear();
                    redraw = true;
                }
                Cmd::Batch(v) => stack.extend(v.into_iter().rev().map(|c| (c, depth))),
                Cmd::Msg(m) => {
                    redraw = true;
                    if depth >= MAX_CHAIN {
                        self.fault = Some(format!(
                            "message chain deeper than {MAX_CHAIN}: update keeps returning Cmd::Msg"
                        ));
                        break;
                    }
                    let next = self.app.update(m);
                    stack.push((next, depth + 1));
                }
            }
        }
        StepOut {
            redraw,
            quit: self.quit,
        }
    }

    /// Installs `t` at the current colour depth and tells the app.
    fn switch_theme(&mut self, t: &Theme) -> Cmd<A::Msg> {
        self.theme = self.theme.carry_over(t).quantize(self.theme.depth());
        self.app.theme_changed(t.name())
    }

    /// Renders the view into `buf` over `area`, then reconciles focus with the new ring.
    ///
    /// When focus moved during reconciliation the frame is rendered again so the focus
    /// style shows. Errors (class, keymap, fault) become a full-area error panel and `Ok`.
    pub fn draw(&mut self, area: Rect, buf: &mut Buffer) -> Result<(), TuiError> {
        self.size = (area.width, area.height);
        self.view_error = None;
        let msg = self.fault.clone().or_else(|| self.try_draw(area, buf));
        if let Some(m) = msg {
            self.ring.clear();
            self.hits.clear();
            self.cursor = None;
            error_panel(&m, area, buf);
        }
        Ok(())
    }

    fn try_draw(&mut self, area: Rect, buf: &mut Buffer) -> Option<String> {
        let view = self.app.view();
        if let Some(e) = self.app.keys().error() {
            if let TuiError::Key(k) = e {
                self.view_error = Some(TuiError::Key(k.clone()));
            }
            return Some(e.to_string());
        }
        let out = match render_with(
            &view,
            area,
            buf,
            &self.theme,
            self.focus.current(),
            self.hovered.as_deref(),
        ) {
            Ok(o) => o,
            Err(e) => return Some(self.keep(e)),
        };
        let modal = view.active_modal();
        let mut layers = (out.hits, out.cursor);
        self.ring = out
            .focus
            .into_iter()
            .map(|(id, _)| id)
            .filter(|id| modal.is_none_or(|m| m.find(id).is_some()))
            .collect();
        let before = self.focus.current().map(str::to_owned);
        self.focus.sync(&self.ring);
        for req in std::mem::take(&mut self.focus_req) {
            match req {
                FocusReq::Id(id) if self.ring.contains(&id) => self.focus.set(&id),
                FocusReq::Id(_) => {}
                FocusReq::Next => {
                    self.focus.next(&self.ring);
                }
                FocusReq::Prev => {
                    self.focus.prev(&self.ring);
                }
            }
        }
        if self.focus.current() != before.as_deref() {
            buf.reset();
            match render_with(
                &view,
                area,
                buf,
                &self.theme,
                self.focus.current(),
                self.hovered.as_deref(),
            ) {
                Ok(o) => layers = (o.hits, o.cursor),
                Err(e) => return Some(self.keep(e)),
            }
        }
        (self.hits, self.cursor) = layers;
        self.draw_layers(&view, area, buf);
        None
    }

    /// Paints the runtime's own overlays over the view: the which-key popup while a sequence
    /// is pending, the keymap help while it is open.
    fn draw_layers(&mut self, view: &Node<A::Msg>, area: Rect, buf: &mut Buffer) {
        let popup: Option<(Node<()>, Placement)> = if self.help {
            let keymap = self.app.keys();
            let path: Vec<&str> = self
                .focus
                .current()
                .map(|id| view.path(id))
                .unwrap_or_default()
                .into_iter()
                .filter_map(Node::focus_id)
                .collect();
            let sections = help_sections(self.app.help(), &keymap, &path);
            self.cursor = None;
            Some((keymap_help(&sections), Placement::Center))
        } else if self.pending.is_empty() {
            None
        } else {
            let keymap = self.app.keys();
            let keys: Vec<String> = self.pending.iter().map(ToString::to_string).collect();
            let keys = keys.join(" ");
            let title = match keymap.group_label(&self.pending) {
                Some(l) => format!("{keys} · {l}"),
                None => keys,
            };
            Some((
                which_key(&title, &keymap.continuations(&self.pending)),
                Placement::BottomRight,
            ))
        };
        if let Some((node, at)) = popup {
            let layer: Node<()> = col("", [node.overlay(at)]);
            // The popup's classes are fixed and valid, so this cannot fail.
            let _ = render_with(&layer, area, buf, &self.theme, None, None);
        }
    }

    fn keep(&mut self, e: TuiError) -> String {
        let msg = e.to_string();
        if let TuiError::Class(c) = e {
            self.view_error = Some(TuiError::Class(c));
        }
        msg
    }
}

fn error_panel(msg: &str, area: Rect, buf: &mut Buffer) {
    let st = Style::new().fg(Color::White).bg(Color::Red);
    buf.set_style(area, st);
    let body = format!("cascivo-tui error\n\n{msg}\n\nPress q or ctrl+c to quit.");
    Paragraph::new(body)
        .style(st)
        .wrap(Wrap { trim: false })
        .render(area, buf);
}

/// Runs `app` full-screen with default options.
///
/// `A::Msg: Send` because [`Cmd::Task`] results come back from a worker thread.
///
/// # Errors
/// Terminal I/O failures. The terminal is restored on every exit path.
pub fn run<A: App>(app: A) -> Result<(), TuiError>
where
    A::Msg: Send,
{
    run_with(app, RunOptions::default())
}

/// Runs `app` full-screen. Theme: `opts.theme`, else `CASCIVO_THEME`, else the default;
/// quantized to [`ColorDepth::from_env`].
///
/// # Errors
/// Terminal I/O failures, or an unknown theme name (as an I/O error).
pub fn run_with<A: App>(app: A, opts: RunOptions) -> Result<(), TuiError>
where
    A::Msg: Send,
{
    let name = opts
        .theme
        .clone()
        .or_else(|| std::env::var("CASCIVO_THEME").ok());
    let theme = match name {
        Some(n) => Theme::by_name(&n).cloned().ok_or_else(|| {
            std::io::Error::other(format!(
                "unknown theme \"{n}\"; available: {}",
                Theme::names().join(", ")
            ))
        })?,
        None => Theme::default(),
    }
    .quantize(ColorDepth::from_env());
    let mut term = ratatui::try_init()?;
    let features = Features::from(&opts);
    features.install_panic_hook();
    let res = features
        .enable()
        .and_then(|()| event_loop(&mut term, app, theme, opts.tick_rate, features));
    features.disable();
    let restored = ratatui::try_restore();
    res.and(restored.map_err(Into::into))
}

/// The opt-in terminal modes of [`RunOptions`].
#[derive(Debug, Clone, Copy)]
struct Features {
    mouse: bool,
    paste: bool,
    focus: bool,
    kitty: bool,
}

impl From<&RunOptions> for Features {
    fn from(o: &RunOptions) -> Self {
        Self {
            mouse: o.mouse,
            paste: o.paste,
            focus: o.focus_events,
            kitty: o.kitty_keyboard
                && ratatui::crossterm::terminal::supports_keyboard_enhancement().unwrap_or(false),
        }
    }
}

impl Features {
    fn enable(self) -> Result<(), TuiError> {
        use ratatui::crossterm::event::{
            EnableBracketedPaste, EnableFocusChange, EnableMouseCapture, KeyboardEnhancementFlags,
            PushKeyboardEnhancementFlags,
        };
        use ratatui::crossterm::execute;
        let mut out = std::io::stdout();
        if self.mouse {
            execute!(out, EnableMouseCapture)?;
        }
        if self.paste {
            execute!(out, EnableBracketedPaste)?;
        }
        if self.focus {
            execute!(out, EnableFocusChange)?;
        }
        if self.kitty {
            execute!(
                out,
                PushKeyboardEnhancementFlags(KeyboardEnhancementFlags::DISAMBIGUATE_ESCAPE_CODES)
            )?;
        }
        Ok(())
    }

    /// Best effort: runs on exit and from the panic hook, where an error has nowhere to go.
    fn disable(self) {
        use ratatui::crossterm::event::{
            DisableBracketedPaste, DisableFocusChange, DisableMouseCapture,
            PopKeyboardEnhancementFlags,
        };
        use ratatui::crossterm::execute;
        let mut out = std::io::stdout();
        if self.kitty {
            let _ = execute!(out, PopKeyboardEnhancementFlags);
        }
        if self.focus {
            let _ = execute!(out, DisableFocusChange);
        }
        if self.paste {
            let _ = execute!(out, DisableBracketedPaste);
        }
        if self.mouse {
            let _ = execute!(out, DisableMouseCapture);
        }
    }

    /// Without this a panic would leave the terminal reporting mouse moves into the shell.
    fn install_panic_hook(self) {
        if !(self.mouse || self.paste || self.focus || self.kitty) {
            return;
        }
        let prev = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            self.disable();
            prev(info);
        }));
    }
}

/// Runs `task` on a new thread and sends its result into the loop.
fn spawn_task<M: Send + 'static>(task: Task<M>, waker: Waker<M>) {
    // A send fails only once the loop has exited; the result is then unwanted.
    std::thread::spawn(move || {
        let _ = waker.send(task());
    });
}

/// Lets the loop stop the input thread from reading stdin while a child owns the terminal.
#[derive(Default)]
struct InputGate {
    paused: std::sync::atomic::AtomicBool,
    parked: std::sync::atomic::AtomicBool,
}

impl InputGate {
    /// Returns once the input thread is idle (at most one poll interval later).
    fn pause(&self) {
        use std::sync::atomic::Ordering;
        self.paused.store(true, Ordering::SeqCst);
        let until = Instant::now() + INPUT_POLL * 4;
        while !self.parked.load(Ordering::SeqCst) && Instant::now() < until {
            std::thread::sleep(Duration::from_millis(2));
        }
    }

    fn resume(&self) {
        self.paused
            .store(false, std::sync::atomic::Ordering::SeqCst);
    }
}

/// Runs `f` between `leave` and `enter`; `enter` runs even when `f` panics, which then resumes.
fn run_suspended(f: impl FnOnce(), leave: impl FnOnce(), enter: impl FnOnce()) {
    leave();
    let res = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f));
    enter();
    if let Err(p) = res {
        std::panic::resume_unwind(p);
    }
}

/// Gives the terminal back to the shell: modes off, cooked mode, main screen, cursor shown.
fn leave_terminal(features: Features) {
    use ratatui::crossterm::{cursor::Show, execute, terminal};
    features.disable();
    let mut out = std::io::stdout();
    let _ = execute!(out, Show, terminal::LeaveAlternateScreen);
    let _ = terminal::disable_raw_mode();
}

/// Takes the terminal back after [`leave_terminal`]. Best effort, like `disable`.
fn enter_terminal(features: Features) {
    use ratatui::crossterm::{execute, terminal};
    let _ = terminal::enable_raw_mode();
    let _ = execute!(std::io::stdout(), terminal::EnterAlternateScreen);
    let _ = features.enable();
}

/// How long the input thread blocks in one `poll`, so it notices the loop has ended.
const INPUT_POLL: Duration = Duration::from_millis(50);

/// Reads terminal events on a thread so the loop can block on one channel for input,
/// wakers and task results alike.
fn spawn_input<M: Send + 'static>(
    tx: mpsc::Sender<Incoming<M>>,
    stop: std::sync::Arc<std::sync::atomic::AtomicBool>,
    gate: std::sync::Arc<InputGate>,
) {
    use std::sync::atomic::Ordering;
    std::thread::spawn(move || {
        while !stop.load(Ordering::Relaxed) {
            if gate.paused.load(Ordering::SeqCst) {
                gate.parked.store(true, Ordering::SeqCst);
                std::thread::sleep(Duration::from_millis(5));
                continue;
            }
            gate.parked.store(false, Ordering::SeqCst);
            let inc = match event::poll(INPUT_POLL) {
                Ok(false) => continue,
                Ok(true) => match event::read() {
                    Ok(ev) => Incoming::Event(ev),
                    Err(e) => Incoming::Fail(e),
                },
                Err(e) => Incoming::Fail(e),
            };
            let fail = matches!(inc, Incoming::Fail(_));
            if tx.send(inc).is_err() || fail {
                break;
            }
        }
    });
}

fn event_loop<A: App>(
    term: &mut ratatui::DefaultTerminal,
    app: A,
    theme: Theme,
    tick_rate: Option<Duration>,
    features: Features,
) -> Result<(), TuiError>
where
    A::Msg: Send,
{
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};
    let clock = Instant::now();
    let sz = term.size()?;
    let (waker, rx) = channel::<A::Msg>();
    let mut rt = Runtime::new(app, theme, sz.width, sz.height);
    rt.app_mut().connect(waker.clone());
    let stop = Arc::new(AtomicBool::new(false));
    let gate = Arc::new(InputGate::default());
    spawn_input(waker.tx.clone(), Arc::clone(&stop), Arc::clone(&gate));
    let res = (|| {
        let mut out = rt.start(clock.elapsed());
        let mut redraw = true;
        while !out.quit {
            for task in rt.take_tasks() {
                spawn_task(task, waker.clone());
            }
            let suspends = rt.take_suspends();
            if !suspends.is_empty() {
                gate.pause();
                for f in suspends {
                    run_suspended(f, || leave_terminal(features), || enter_terminal(features));
                }
                gate.resume();
                term.clear()?;
                redraw = true;
            }
            if redraw {
                term.draw(|f| {
                    let area = f.area();
                    // Infallible: errors are painted as a panel.
                    let _ = rt.draw(area, f.buffer_mut());
                    if let Some((x, y)) = rt.cursor() {
                        f.set_cursor_position((x, y));
                    }
                })?;
            }
            let now = clock.elapsed();
            let wait = [rt.next_deadline().map(|d| d.saturating_sub(now)), tick_rate]
                .into_iter()
                .flatten()
                .min()
                .unwrap_or(Duration::from_secs(3600));
            out = match rx.recv_timeout(wait) {
                Ok(first) => drain(&mut rt, first, &rx, || clock.elapsed())?,
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    let o = rt.poll_ticks(clock.elapsed());
                    StepOut {
                        redraw: o.redraw || tick_rate.is_some(),
                        ..o
                    }
                }
                // Unreachable while `waker` is alive; treat as a quit.
                Err(mpsc::RecvTimeoutError::Disconnected) => StepOut {
                    redraw: false,
                    quit: true,
                },
            };
            redraw = out.redraw;
        }
        Ok(())
    })();
    stop.store(true, Ordering::Relaxed);
    res
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::keys::Keymap;
    use crate::layout::RenderCx;
    use crate::node::Node;
    use crate::node::{Widget, col, text};
    use ratatui::crossterm::event::{KeyCode, KeyEventState};

    const T0: Duration = Duration::ZERO;

    #[derive(Clone, Debug, PartialEq)]
    enum M {
        Log(u32),
        Quit,
        Burst,
        Loop,
        Later(u32),
        Schedule,
        Show,
        FocusC,
        Next,
        Prev,
    }

    #[derive(Default)]
    struct Rec {
        seen: Vec<u32>,
        bad_class: bool,
        btns: bool,
        extra: bool,
    }

    struct Btn(&'static str);
    impl Widget<M> for Btn {
        fn render(&self, a: Rect, b: &mut Buffer, _: &RenderCx<'_>) {
            b.set_string(a.x, a.y, self.0, Style::new());
        }
        fn focusable(&self) -> bool {
            true
        }
    }

    impl App for Rec {
        type Msg = M;
        fn update(&mut self, m: M) -> Cmd<M> {
            match m {
                M::Log(n) | M::Later(n) => {
                    self.seen.push(n);
                    Cmd::None
                }
                M::Quit => Cmd::Quit,
                M::Burst => Cmd::batch([
                    Cmd::Msg(M::Log(1)),
                    Cmd::batch([Cmd::Msg(M::Log(2)), Cmd::Msg(M::Log(3))]),
                    Cmd::Msg(M::Log(4)),
                ]),
                M::Loop => Cmd::Msg(M::Loop),
                M::Show => {
                    self.extra = true;
                    Cmd::focus("c")
                }
                M::FocusC => Cmd::focus("c"),
                M::Next => Cmd::FocusNext,
                M::Prev => Cmd::FocusPrev,
                M::Schedule => {
                    Cmd::batch([Cmd::tick(100, M::Later(1)), Cmd::tick(50, M::Later(2))])
                }
            }
        }
        fn view(&self) -> Node<M> {
            if self.bad_class {
                return col("bg-primry", []);
            }
            if self.btns {
                let mut kids = vec![
                    Node::leaf("h-1", Btn("one")).id("a"),
                    Node::leaf("h-1", Btn("two")).id("b"),
                ];
                if self.extra {
                    kids.push(Node::leaf("h-1", Btn("three")).id("c"));
                }
                return col("", kids);
            }
            col("", [text("hi").into()])
        }
        fn keys(&self) -> Keymap<M> {
            Keymap::new()
                .bind("a", "log", M::Log(7))
                .bind("q", "quit", M::Quit)
                .bind("b", "burst", M::Burst)
                .bind("l", "loop", M::Loop)
                .bind("s", "sched", M::Schedule)
        }
    }

    fn rt(app: Rec) -> Runtime<Rec> {
        Runtime::new(app, Theme::default(), 20, 5)
    }

    fn key(c: char, kind: KeyEventKind) -> Event {
        Event::Key(KeyEvent {
            code: KeyCode::Char(c),
            modifiers: KeyModifiers::NONE,
            kind,
            state: KeyEventState::NONE,
        })
    }

    fn press(c: char) -> Event {
        key(c, KeyEventKind::Press)
    }

    fn special(code: KeyCode, mods: KeyModifiers) -> Event {
        Event::Key(KeyEvent::new(code, mods))
    }

    fn drawn(r: &mut Runtime<Rec>) -> Buffer {
        let area = Rect::new(0, 0, 40, 6);
        let mut buf = Buffer::empty(area);
        r.draw(area, &mut buf).unwrap();
        buf
    }

    fn text_of(b: &Buffer) -> String {
        b.content().iter().map(|c| c.symbol()).collect()
    }

    #[test]
    fn press_is_handled_release_and_repeat_ignored() {
        let mut r = rt(Rec::default());
        let o = r.step(press('a'), T0);
        assert_eq!(r.app().seen, vec![7]);
        assert_eq!(
            o,
            StepOut {
                redraw: true,
                quit: false
            }
        );
        for kind in [KeyEventKind::Release, KeyEventKind::Repeat] {
            let o = r.step(key('a', kind), T0);
            assert_eq!(o, StepOut::default());
        }
        assert_eq!(r.app().seen, vec![7]);
    }

    #[test]
    fn set_theme_cmd_switches_or_faults() {
        let mut r = rt(Rec::default());
        let o = r.apply(Cmd::SetTheme("light".into()), T0);
        assert!(o.redraw && r.fault().is_none());
        assert_eq!(r.theme().name(), "light");
        r.apply(Cmd::SetTheme("nope".into()), T0);
        assert!(
            r.fault()
                .is_some_and(|f| f.contains("unknown theme \"nope\""))
        );
    }

    #[test]
    fn next_and_prev_theme_cycle_built_in_order() {
        let names = Theme::names();
        let mut r = rt(Rec::default());
        r.apply(Cmd::SetTheme(names[0].into()), T0);
        assert!(r.apply(Cmd::NextTheme, T0).redraw);
        assert_eq!(r.theme().name(), names[1]);
        r.apply(Cmd::batch([Cmd::PrevTheme, Cmd::PrevTheme]), T0);
        assert_eq!(r.theme().name(), names[names.len() - 1]);
        r.apply(Cmd::NextTheme, T0);
        assert_eq!(r.theme().name(), names[0]);
    }

    #[test]
    fn theme_changed_hook_sees_start_and_every_switch() {
        #[derive(Default)]
        struct Tm(Vec<String>);
        impl App for Tm {
            type Msg = ();
            fn update(&mut self, (): ()) -> Cmd<()> {
                Cmd::None
            }
            fn view(&self) -> Node<()> {
                col("", [])
            }
            fn theme_changed(&mut self, name: &str) -> Cmd<()> {
                self.0.push(name.to_owned());
                Cmd::None
            }
        }
        let start = Theme::by_name("light").unwrap().clone();
        let mut r = Runtime::new(Tm::default(), start, 10, 4);
        r.start(T0);
        r.apply(Cmd::SetTheme("dark".into()), T0);
        r.apply(Cmd::NextTheme, T0);
        let after_dark = r.theme().name().to_owned();
        r.apply(Cmd::SetTheme("nope".into()), T0);
        assert_eq!(r.app().0, ["light", "dark", after_dark.as_str()]);
    }

    #[test]
    fn resize_redraws_and_records_size() {
        let mut r = rt(Rec::default());
        let o = r.step(Event::Resize(30, 9), T0);
        assert!(o.redraw && !o.quit);
        assert_eq!(r.size(), (30, 9));
        assert_eq!(r.step(Event::FocusGained, T0), StepOut::default());
    }

    #[test]
    fn quit_cmd_ends() {
        let mut r = rt(Rec::default());
        let o = r.step(press('q'), T0);
        assert!(o.quit && r.quit_requested());
    }

    #[test]
    fn ctrl_c_always_quits() {
        let mut r = rt(Rec::default());
        let o = r.step(special(KeyCode::Char('c'), KeyModifiers::CONTROL), T0);
        assert!(o.quit);
    }

    #[test]
    fn batch_order_preserved() {
        let mut r = rt(Rec::default());
        r.step(press('b'), T0);
        assert_eq!(r.app().seen, vec![1, 2, 3, 4]);
    }

    #[test]
    fn quit_drops_later_siblings() {
        let mut r = rt(Rec::default());
        let o = r.apply(
            Cmd::batch([Cmd::Msg(M::Log(1)), Cmd::Quit, Cmd::Msg(M::Log(2))]),
            T0,
        );
        assert!(o.quit);
        assert_eq!(r.app().seen, vec![1]);
    }

    #[test]
    fn msg_chain_terminates_with_fault_and_panel() {
        let mut r = rt(Rec::default());
        let o = r.step(press('l'), T0);
        assert!(o.redraw && !o.quit);
        assert!(r.fault().unwrap().contains("64"));
        let t = text_of(&drawn(&mut r));
        assert!(t.contains("message chain deeper"), "{t}");
        // Keys are dead except q.
        r.step(press('a'), T0);
        assert!(r.app().seen.is_empty());
        assert!(r.step(press('q'), T0).quit);
    }

    #[test]
    fn tab_moves_focus_across_ring() {
        let mut r = rt(Rec {
            btns: true,
            ..Rec::default()
        });
        drawn(&mut r);
        assert_eq!(r.focused(), Some("a"));
        let o = r.step(special(KeyCode::Tab, KeyModifiers::NONE), T0);
        assert!(o.redraw);
        assert_eq!(r.focused(), Some("b"));
        r.step(special(KeyCode::Tab, KeyModifiers::NONE), T0);
        assert_eq!(r.focused(), Some("a"));
        r.step(special(KeyCode::BackTab, KeyModifiers::SHIFT), T0);
        assert_eq!(r.focused(), Some("b"));
    }

    fn btns() -> Runtime<Rec> {
        rt(Rec {
            btns: true,
            ..Rec::default()
        })
    }

    #[test]
    fn focus_cmd_targets_id_added_by_the_next_view() {
        let mut r = btns();
        drawn(&mut r);
        let o = r.apply(Cmd::Msg(M::Show), T0);
        assert!(o.redraw);
        // Not applied until the view that contains "c" has been drawn.
        assert_eq!(r.focused(), Some("a"));
        drawn(&mut r);
        assert_eq!(r.focused(), Some("c"));
    }

    #[test]
    fn focus_cmd_ignores_unknown_id() {
        let mut r = btns();
        drawn(&mut r);
        r.apply(Cmd::Msg(M::FocusC), T0);
        drawn(&mut r);
        assert_eq!(r.focused(), Some("a"));
    }

    #[test]
    fn focus_next_and_prev_cmds_wrap() {
        let mut r = btns();
        drawn(&mut r);
        r.apply(Cmd::Msg(M::Next), T0);
        drawn(&mut r);
        assert_eq!(r.focused(), Some("b"));
        r.apply(Cmd::batch([Cmd::FocusNext, Cmd::FocusNext]), T0);
        drawn(&mut r);
        assert_eq!(r.focused(), Some("b"));
        r.apply(Cmd::Msg(M::Prev), T0);
        drawn(&mut r);
        assert_eq!(r.focused(), Some("a"));
    }

    #[test]
    fn task_cmd_is_queued_not_run() {
        let mut r = rt(Rec::default());
        let o = r.apply(
            Cmd::batch([Cmd::task(|| M::Log(9)), Cmd::Msg(M::Log(1))]),
            T0,
        );
        assert!(o.redraw);
        assert_eq!(r.app().seen, vec![1]);
        let tasks = r.take_tasks();
        assert_eq!(tasks.len(), 1);
        assert!(r.take_tasks().is_empty());
        for t in tasks {
            r.apply(Cmd::Msg(t()), T0);
        }
        assert_eq!(r.app().seen, vec![1, 9]);
    }

    #[test]
    fn spawn_task_runs_off_the_calling_thread() {
        let (waker, rx) = channel();
        let here = std::thread::current().id();
        spawn_task(Box::new(move || std::thread::current().id() != here), waker);
        let got = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert!(matches!(got, Incoming::Msg(true)));
    }

    #[test]
    fn suspend_is_queued_and_runs_between_leave_and_enter() {
        use std::sync::{Arc, Mutex};
        let mut r = Runtime::new(Rec::default(), Theme::default(), 20, 5);
        let log = Arc::new(Mutex::new(Vec::new()));
        let l = Arc::clone(&log);
        r.apply(Cmd::suspend(move || l.lock().unwrap().push("f")), T0);
        let fs = r.take_suspends();
        assert_eq!(fs.len(), 1);
        assert!(r.take_suspends().is_empty());
        let (a, b) = (Arc::clone(&log), Arc::clone(&log));
        for f in fs {
            run_suspended(
                f,
                || a.lock().unwrap().push("leave"),
                || b.lock().unwrap().push("enter"),
            );
        }
        assert_eq!(*log.lock().unwrap(), ["leave", "f", "enter"]);
    }

    #[test]
    fn suspend_restores_the_terminal_when_the_closure_panics() {
        use std::sync::atomic::{AtomicBool, Ordering};
        let entered = AtomicBool::new(false);
        let res = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            run_suspended(
                || panic!("boom"),
                || {},
                || entered.store(true, Ordering::SeqCst),
            );
        }));
        assert!(res.is_err());
        assert!(entered.load(Ordering::SeqCst));
    }

    #[test]
    fn cmd_debug_and_eq_handle_tasks() {
        let t: Cmd<u8> = Cmd::task(|| 1);
        assert_eq!(format!("{t:?}"), "Task(..)");
        assert_ne!(t, Cmd::task(|| 1));
        assert_eq!(Cmd::<u8>::focus("a"), Cmd::Focus("a".into()));
        assert_eq!(
            format!("{:?}", Cmd::batch([Cmd::Msg(2u8)])),
            "Batch([Msg(2)])"
        );
    }

    #[test]
    fn tick_fires_after_deadline_only_in_order() {
        let ms = Duration::from_millis;
        let mut r = rt(Rec::default());
        r.step(press('s'), ms(1000));
        assert_eq!(r.next_deadline(), Some(ms(1050)));
        assert_eq!(r.poll_ticks(ms(1049)), StepOut::default());
        assert!(r.app().seen.is_empty());
        assert!(r.poll_ticks(ms(1050)).redraw);
        assert_eq!(r.app().seen, vec![2]);
        r.poll_ticks(ms(2000));
        assert_eq!(r.app().seen, vec![2, 1]);
        assert_eq!(r.next_deadline(), None);
    }

    #[test]
    fn class_error_paints_panel() {
        let mut r = rt(Rec {
            bad_class: true,
            ..Rec::default()
        });
        let t = text_of(&drawn(&mut r));
        assert!(t.contains("bg-primry"), "{t}");
        r.step(press('a'), T0);
        assert!(r.app().seen.is_empty());
        assert!(r.step(press('q'), T0).quit);
    }

    #[test]
    fn keymap_error_paints_panel() {
        struct Bad;
        impl App for Bad {
            type Msg = ();
            fn update(&mut self, (): ()) -> Cmd<()> {
                Cmd::None
            }
            fn view(&self) -> Node<()> {
                col("", [])
            }
            fn keys(&self) -> Keymap<()> {
                Keymap::new().bind("nope", "x", ())
            }
        }
        let mut r = Runtime::new(Bad, Theme::default(), 40, 6);
        let area = Rect::new(0, 0, 40, 6);
        let mut buf = Buffer::empty(area);
        r.draw(area, &mut buf).unwrap();
        assert!(text_of(&buf).contains("nope"));
    }

    #[test]
    fn modal_traps_focus_ring() {
        struct Modal;
        impl Widget<()> for Modal {
            fn render(&self, _: Rect, _: &mut Buffer, _: &RenderCx<'_>) {}
            fn traps_focus(&self) -> bool {
                true
            }
        }
        struct Ap;
        impl App for Ap {
            type Msg = ();
            fn update(&mut self, (): ()) -> Cmd<()> {
                Cmd::None
            }
            fn view(&self) -> Node<()> {
                col(
                    "",
                    [
                        Node::leaf("h-1", Btn2).id("bg"),
                        Node::leaf("h-1", Modal).id("m"),
                    ],
                )
            }
        }
        struct Btn2;
        impl Widget<()> for Btn2 {
            fn render(&self, _: Rect, _: &mut Buffer, _: &RenderCx<'_>) {}
            fn focusable(&self) -> bool {
                true
            }
        }
        let v = Ap.view();
        assert_eq!(v.active_modal().and_then(Node::focus_id), Some("m"));
        let mut r = Runtime::new(Ap, Theme::default(), 10, 4);
        let area = Rect::new(0, 0, 10, 4);
        r.draw(area, &mut Buffer::empty(area)).unwrap();
        // Modal is a leaf that is not focusable, so the trapped ring is empty: bg not reachable.
        assert_eq!(r.focused(), None);
    }
}
