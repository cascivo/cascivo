//! The MVU runtime: a pure, clock-injected [`Runtime`] plus the thin terminal loop [`run`].
//!
//! Time is a `Duration` since an arbitrary start the caller chooses (the loop uses
//! `Instant::elapsed`), so tick behaviour is deterministic in tests.

use std::sync::mpsc;
use std::time::{Duration, Instant};

use ratatui::backend::CrosstermBackend;
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{
    self, Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers, MouseEvent,
};
use ratatui::layout::Rect;
use ratatui::style::{Color, Style};
use ratatui::widgets::{Paragraph, Widget as _, Wrap};

use crate::app::{App, Cmd, Task};
use crate::driver::{Call, Core, Looped, Pointer};
use crate::error::TuiError;
use crate::events::{Hit, Mouse};
use crate::help::help_sections;
use crate::keys::{Chord, Dispatch, Keymap, Route};
use crate::layout::render_with;
use crate::node::{Node, Placement, col};
use crate::term::{
    CURSOR_SHAPE_RESET, CursorShape, DrawHook, FrameHold, FrameHook, FrameStats, FrameWriter,
    LoopStats, PanicFilter, reset_cursor_shape, set_cursor_shape,
};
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
    /// delay), where the terminal supports it; ignored elsewhere. Support is queried
    /// (`CSI ? u`) before the flags are pushed; [`Runtime::kitty`] reports the answer.
    pub kitty_keyboard: bool,
    /// Mouse motion (hover) reports while [`mouse`](Self::mouse) is on: `None` or
    /// `Some(true)` reports them, `Some(false)` keeps only presses, drags, releases and wheel.
    /// [`Cmd::MouseMotion`] switches at runtime.
    pub hover: Option<bool>,
    /// Wrap each frame in a DEC 2026 synchronized update, so terminals that support it show
    /// whole frames only (others ignore the sequence).
    pub sync_updates: bool,
    /// Draw at most once per this interval: events arriving faster are applied and their
    /// frames coalesced into one draw at the end of the interval.
    pub min_frame: Option<Duration>,
    /// Rewrites the panic text (`thread '…' panicked at …:\nmessage`) printed after the
    /// terminal is restored, to redact secrets. `None` prints the default report.
    pub panic_hook: Option<PanicFilter>,
    /// Called around every draw ([`DrawPhase`]), for probes and profilers.
    pub draw_hook: Option<DrawHook>,
    /// Let the app see `ctrl+c` first: a [`Surface`](crate::Surface) gets it in `event` and
    /// the loop quits only when `event` returns `None`; an [`App`] gets it through its keys
    /// and the loop quits only when nothing handles it. Off (the default), `ctrl+c` always
    /// quits before the app sees it. On an error panel `ctrl+c` always quits.
    pub pass_ctrl_c: bool,
    /// Draw into a fixed viewport sized once at start and again on each `Event::Resize` (and
    /// after a [`Cmd::Suspend`]), instead of a full-screen one that queries the terminal size
    /// on every frame.
    pub fixed_viewport: bool,
    /// Called after each frame is flushed to the terminal ([`FrameStats`]), for perf gates
    /// that need per-input samples.
    pub frame_hook: Option<FrameHook>,
    /// How long the input thread blocks in one poll for terminal input before it checks
    /// whether the loop stopped or paused it (`None`: 50 ms, the floor is 1 ms). Each expiry
    /// is a wake-up of an idle app; a longer interval saves CPU but delays a
    /// [`Cmd::Suspend`] (the reader must park first) and the reader's exit by up to one
    /// interval.
    pub input_poll: Option<Duration>,
}

impl RunOptions {
    /// The input thread's poll interval: [`input_poll`](Self::input_poll) or 50 ms, at
    /// least 1 ms (a zero timeout would spin).
    pub(crate) fn input_poll(&self) -> Duration {
        self.input_poll
            .unwrap_or(INPUT_POLL)
            .max(Duration::from_millis(1))
    }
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

/// The receiving end of a [`Waker`] made before the loop starts ([`inbox`]); hand both to
/// [`run_with_inbox`] or [`driver::run_with_inbox`](crate::driver::run_with_inbox).
pub struct Inbox<M>(pub(crate) mpsc::Receiver<Incoming<M>>);

impl<M> std::fmt::Debug for Inbox<M> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Inbox")
    }
}

/// A [`Waker`] and its [`Inbox`], made before the loop starts, so background work started
/// before the first frame can already send. Messages sent early wait in the inbox and run
/// through `update` after `init`.
///
/// ```
/// let (waker, _inbox) = cascivo_tui::runtime::inbox::<u8>();
/// assert!(waker.send(1));
/// ```
pub fn inbox<M>() -> (Waker<M>, Inbox<M>) {
    let (w, rx) = channel();
    (w, Inbox(rx))
}

/// A waker and the receiving end the loop drains.
pub(crate) fn channel<M>() -> (Waker<M>, mpsc::Receiver<Incoming<M>>) {
    let (tx, rx) = mpsc::channel();
    (Waker { tx }, rx)
}

/// Feeds one incoming item to a driver.
pub(crate) fn feed<L: Looped>(rt: &mut L, inc: Incoming<L::Msg>, now: Duration) -> StepOut {
    match inc {
        Incoming::Event(e) => rt.step(e, now),
        Incoming::Msg(m) => rt.message(m, now),
        Incoming::Fail(_) => StepOut::default(),
    }
}

/// Applies `first` and everything already queued behind it, then the ticks due, and reports
/// whether the screen needs one draw. Shared by the real loop and [`TestApp`](crate::TestApp)
/// so tests exercise the coalescing the terminal gets. `now` is read afresh per item.
///
/// # Errors
/// The input thread's I/O failure, when one is queued.
pub(crate) fn drain<L: Looped>(
    rt: &mut L,
    first: Incoming<L::Msg>,
    rx: &mpsc::Receiver<Incoming<L::Msg>>,
    mut now: impl FnMut() -> Duration,
) -> Result<StepOut, std::io::Error> {
    rt.core_mut().stats.wakes += 1;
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
    core: Core<A::Msg>,
    pending: Vec<Chord>,
    help: bool,
    term_focused: bool,
    view_error: Option<TuiError>,
}

impl<A: App> Runtime<A> {
    /// A runtime for `app` at `cols` x `rows`.
    pub fn new(app: A, theme: Theme, cols: u16, rows: u16) -> Self {
        Self {
            app,
            core: Core::new(theme, cols, rows),
            pending: Vec::new(),
            help: false,
            term_focused: true,
            view_error: None,
        }
    }

    /// Takes the [`Cmd::Emit`] bytes queued since the last call, in command order. The loop
    /// writes them after each draw.
    pub fn take_emitted(&mut self) -> Vec<Vec<u8>> {
        std::mem::take(&mut self.core.emitted)
    }

    /// The mouse motion setting of the last [`Cmd::MouseMotion`] (or
    /// [`set_mouse_motion`](Self::set_mouse_motion)); `None` when never set (reports on).
    pub fn mouse_motion(&self) -> Option<bool> {
        self.core.motion
    }

    /// Sets the mouse motion setting, as [`Cmd::MouseMotion`] does.
    pub fn set_mouse_motion(&mut self, on: bool) {
        self.core.motion = Some(on);
    }

    /// Whether the terminal confirmed the kitty keyboard protocol (and its flags were
    /// pushed). `false` without [`RunOptions::kitty_keyboard`], and in a plain `Runtime`
    /// until [`set_kitty`](Self::set_kitty).
    pub fn kitty(&self) -> bool {
        self.core.kitty
    }

    /// Records whether the kitty keyboard protocol is active (the loop does this after its
    /// query; a custom loop or a test can too).
    pub fn set_kitty(&mut self, on: bool) {
        self.core.kitty = on;
    }

    /// The cursor shape the last draw asked for
    /// ([`RenderCx::set_cursor_shape`](crate::layout::RenderCx::set_cursor_shape)).
    pub fn cursor_shape(&self) -> Option<(CursorShape, bool)> {
        self.core.cursor_shape
    }

    /// Draw and loop counters (see [`LoopStats`]).
    pub fn stats(&self) -> LoopStats {
        self.core.stats
    }

    /// Installs a probe called around every [`draw`](Self::draw); `None` removes it.
    pub fn set_draw_hook(&mut self, hook: Option<DrawHook>) {
        self.core.draw_hook = hook;
    }

    /// The hit map of the last [`draw`](Self::draw) (see [`events`](crate::events)).
    pub fn hits(&self) -> &[Hit] {
        &self.core.hits
    }

    /// Where the last draw asked for the hardware cursor
    /// ([`RenderCx::set_cursor`](crate::layout::RenderCx::set_cursor)); `None` hides it.
    pub fn cursor(&self) -> Option<(u16, u16)> {
        self.core.cursor
    }

    /// The chords of an unfinished key sequence (empty when none).
    pub fn pending_keys(&self) -> &[Chord] {
        &self.pending
    }

    /// The id of the node under the mouse pointer, as of the last mouse event.
    pub fn hovered(&self) -> Option<&str> {
        self.core.hovered.as_deref()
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
        self.core.focus.current()
    }

    /// The theme.
    pub fn theme(&self) -> &Theme {
        &self.core.theme
    }

    /// Switches theme (takes effect on the next draw). Unlike the theme commands this does not
    /// call [`App::theme_changed`].
    pub fn set_theme(&mut self, theme: Theme) {
        self.core.theme = theme;
    }

    /// The last known size `(cols, rows)`.
    pub fn size(&self) -> (u16, u16) {
        self.core.size
    }

    /// Whether quit was requested.
    pub fn quit_requested(&self) -> bool {
        self.core.quit
    }

    /// The runtime fault (e.g. chain too deep), if any.
    pub fn fault(&self) -> Option<&str> {
        self.core.fault.as_deref()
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
        std::mem::take(&mut self.core.tasks)
    }

    /// Takes the [`Cmd::Suspend`] closures queued since the last call. The caller runs each
    /// with the terminal handed over (see [`run`]); [`TestApp`](crate::TestApp) runs them inline.
    /// [`Cmd::SuspendMap`] closures stay queued: use [`take_handovers`](Self::take_handovers)
    /// to get both, in command order.
    pub fn take_suspends(&mut self) -> Vec<crate::app::Suspend> {
        self.core.take_suspends()
    }

    /// Takes the [`Cmd::Suspend`] and [`Cmd::SuspendMap`] closures queued since the last call,
    /// in command order. Run each with the terminal handed over and feed a returned message
    /// back with `apply(Cmd::Msg(m), now)`.
    pub fn take_handovers(&mut self) -> Vec<crate::app::Handover<A::Msg>> {
        std::mem::take(&mut self.core.suspends)
    }

    /// Lets the app see `ctrl+c` ([`RunOptions::pass_ctrl_c`]).
    pub fn set_pass_ctrl_c(&mut self, on: bool) {
        self.core.pass_ctrl_c = on;
    }

    /// The [`FrameStats`] of the last draw once its frame is flushed: `began` is when the
    /// terminal write started (before [`draw`](Self::draw)), `flushed` when it ended. The
    /// input latency is reported once per input.
    pub fn frame_done(&mut self, began: Instant, flushed: Instant) -> FrameStats {
        self.core.frame_done(began, flushed)
    }

    /// Whether [`Cmd::Task`] closures are waiting to be taken.
    pub(crate) fn has_tasks(&self) -> bool {
        !self.core.tasks.is_empty()
    }

    /// Earliest pending tick deadline.
    pub fn next_deadline(&self) -> Option<Duration> {
        self.core.next_deadline()
    }

    /// Runs [`App::theme_changed`] with the starting theme, then [`App::init`], at time `now`.
    pub fn start(&mut self, now: Duration) -> StepOut {
        let told = self.app.theme_changed(self.core.theme.name());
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
        if !self.core.admit(&ev) {
            return self.idle();
        }
        match ev {
            Event::Resize(w, h) => {
                self.core.size = (w, h);
                StepOut {
                    redraw: true,
                    quit: self.core.quit,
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
        self.core.idle()
    }

    /// Whether events must be ignored: a fault or a broken view/keymap shows the error panel.
    fn broken(&self, view: &Node<A::Msg>, keymap: &Keymap<A::Msg>) -> bool {
        self.core.fault.is_some() || view.style().is_err() || keymap.error().is_some()
    }

    fn paste(&mut self, text: &str, now: Duration) -> StepOut {
        self.pending.clear();
        let view = self.app.view();
        let keymap = self.app.keys();
        if self.help || self.broken(&view, &keymap) {
            return self.idle();
        }
        let focused = self.core.focus.current().and_then(|id| view.find(id));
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
            if self.core.quit {
                break;
            }
            let view = self.app.view();
            let focused = self.core.focus.current().and_then(|id| view.find(id));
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
        if self.help || self.core.fault.is_some() || view.style().is_err() {
            return self.idle();
        }
        let modal = view.active_modal();
        let in_scope = |id: &str| modal.is_none_or(|m| m.find(id).is_some());
        let Pointer {
            under,
            target,
            item,
            clicks,
            redraw,
        } = self.core.pointer(&me, in_scope, now);
        let ev = |area: Rect| Mouse {
            kind: me.kind,
            column: me.column,
            row: me.row,
            modifiers: me.modifiers,
            area,
            item,
            clicks,
        };
        let inner = |id: &str| self.core.inner(id);
        let mut msg = self.app.raw_mouse(&me, target.as_deref());
        if msg.is_none()
            && let Some(id) = &target
        {
            for node in modal.unwrap_or(&view).path(id).into_iter().rev() {
                let Some(area) = node.focus_id().and_then(inner) else {
                    continue;
                };
                msg = node.handle_mouse(&ev(area));
                if msg.is_some() {
                    break;
                }
            }
        } else if msg.is_none()
            && let Some(m) = modal
        {
            let area = m.focus_id().and_then(inner).unwrap_or_default();
            msg = m.handle_mouse(&ev(area));
        }
        let screen = Rect::new(0, 0, self.core.size.0, self.core.size.1);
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
                quit: self.core.quit,
            },
        }
    }

    /// Delivers every tick due at `now`, earliest first (ties in schedule order).
    pub fn poll_ticks(&mut self, now: Duration) -> StepOut {
        let (app, help, pending) = (&mut self.app, &mut self.help, &mut self.pending);
        self.core
            .poll_ticks(now, &mut |c| Self::call(app, help, pending, c))
    }

    /// The app side of a command: `update`, `theme_changed`, the help toggle.
    fn call(
        app: &mut A,
        help: &mut bool,
        pending: &mut Vec<Chord>,
        c: Call<'_, A::Msg>,
    ) -> Cmd<A::Msg> {
        match c {
            Call::Update(m) => app.update(m),
            Call::ThemeChanged(name) => app.theme_changed(name),
            Call::ToggleHelp => {
                *help = !*help;
                pending.clear();
                Cmd::none()
            }
        }
    }

    fn key(&mut self, k: &KeyEvent, now: Duration) -> StepOut {
        let ctrl_c = k.modifiers == KeyModifiers::CONTROL
            && matches!(k.code, event::KeyCode::Char('c' | 'C'));
        if ctrl_c && (!self.core.pass_ctrl_c || self.help) {
            self.core.quit = true;
            return StepOut {
                redraw: false,
                quit: true,
            };
        }
        let view = self.app.view();
        let keymap = self.app.keys();
        if self.broken(&view, &keymap) {
            let q = k.modifiers.is_empty() && k.code == event::KeyCode::Char('q');
            self.core.quit |= q || ctrl_c;
            return self.idle();
        }
        if self.help {
            let close = matches!(k.code, KeyCode::Esc | KeyCode::Char('?'));
            self.help &= !close;
            return StepOut {
                redraw: close,
                quit: self.core.quit,
            };
        }
        if view.active_modal().is_none()
            && let Some(m) = self.app.intercept_key(k, self.core.focus.current())
        {
            let had_pending = !self.pending.is_empty();
            self.pending.clear();
            let mut out = self.apply(Cmd::Msg(m), now);
            out.redraw |= had_pending;
            return out;
        }
        let focused = self.core.focus.current().and_then(|id| view.find(id));
        let d = self.app.resolve_key(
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
                quit: self.core.quit,
            };
        }
        self.pending.clear();
        let mut out = match d {
            Dispatch::Msg(m) => self.apply(Cmd::Msg(m), now),
            Dispatch::FocusNext => {
                self.core.focus.next(&self.core.ring);
                StepOut {
                    redraw: true,
                    quit: self.core.quit,
                }
            }
            Dispatch::FocusPrev => {
                self.core.focus.prev(&self.core.ring);
                StepOut {
                    redraw: true,
                    quit: self.core.quit,
                }
            }
            Dispatch::Unhandled if ctrl_c => {
                self.core.quit = true;
                self.idle()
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
        let (app, help, pending) = (&mut self.app, &mut self.help, &mut self.pending);
        self.core
            .apply(cmd, now, &mut |c| Self::call(app, help, pending, c))
    }

    /// Renders the view into `buf` over `area`, then reconciles focus with the new ring.
    ///
    /// When focus moved during reconciliation the frame is rendered again so the focus
    /// style shows. Errors (class, keymap, fault) become a full-area error panel and `Ok`.
    pub fn draw(&mut self, area: Rect, buf: &mut Buffer) -> Result<(), TuiError> {
        let began = self.core.begin_draw(area);
        self.view_error = None;
        let msg = self.core.fault.clone().or_else(|| self.try_draw(area, buf));
        if let Some(m) = msg {
            self.core.clear_layers();
            error_panel(&m, area, buf);
        }
        self.core.end_draw(began);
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
            &self.core.theme,
            self.core.focus.current(),
            self.core.hovered.as_deref(),
        ) {
            Ok(o) => o,
            Err(e) => return Some(self.keep(e)),
        };
        let modal = view.active_modal();
        let mut layers = (out.hits, out.cursor, out.cursor_shape);
        let ring = out
            .focus
            .into_iter()
            .map(|(id, _)| id)
            .filter(|id| modal.is_none_or(|m| m.find(id).is_some()))
            .collect();
        if self.core.reconcile(ring) {
            buf.reset();
            match render_with(
                &view,
                area,
                buf,
                &self.core.theme,
                self.core.focus.current(),
                self.core.hovered.as_deref(),
            ) {
                Ok(o) => layers = (o.hits, o.cursor, o.cursor_shape),
                Err(e) => return Some(self.keep(e)),
            }
        }
        (self.core.hits, self.core.cursor, self.core.cursor_shape) = layers;
        self.draw_layers(&view, area, buf);
        None
    }

    /// Paints the runtime's own overlays over the view: the which-key popup while a sequence
    /// is pending, the keymap help while it is open.
    fn draw_layers(&mut self, view: &Node<A::Msg>, area: Rect, buf: &mut Buffer) {
        let popup: Option<(Node<()>, Placement)> = if self.help {
            let keymap = self.app.keys();
            let path: Vec<&str> = self
                .core
                .focus
                .current()
                .map(|id| view.path(id))
                .unwrap_or_default()
                .into_iter()
                .filter_map(Node::focus_id)
                .collect();
            let sections = help_sections(self.app.help(), &keymap, &path);
            self.core.cursor = None;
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
            let _ = render_with(&layer, area, buf, &self.core.theme, None, None);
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

impl<A: App> Looped for Runtime<A> {
    type Msg = A::Msg;
    fn core(&self) -> &Core<A::Msg> {
        &self.core
    }
    fn core_mut(&mut self) -> &mut Core<A::Msg> {
        &mut self.core
    }
    fn connect(&mut self, waker: Waker<A::Msg>) {
        self.app.connect(waker);
    }
    fn start(&mut self, now: Duration) -> StepOut {
        Runtime::start(self, now)
    }
    fn step(&mut self, ev: Event, now: Duration) -> StepOut {
        Runtime::step(self, ev, now)
    }
    fn message(&mut self, msg: A::Msg, now: Duration) -> StepOut {
        self.apply(Cmd::Msg(msg), now)
    }
    fn poll_ticks(&mut self, now: Duration) -> StepOut {
        Runtime::poll_ticks(self, now)
    }
    fn draw(&mut self, area: Rect, buf: &mut Buffer) {
        // Infallible: errors are painted as a panel.
        let _ = Runtime::draw(self, area, buf);
    }
}

pub(crate) fn error_panel(msg: &str, area: Rect, buf: &mut Buffer) {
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
    run_looped(opts, inbox(), |theme, cols, rows| {
        Runtime::new(app, theme, cols, rows)
    })
}

/// [`run_with`] on a [`Waker`] and [`Inbox`] made before the loop ([`inbox`]); the app still
/// gets a waker in [`App::connect`].
///
/// # Errors
/// As [`run_with`].
pub fn run_with_inbox<A: App>(
    app: A,
    opts: RunOptions,
    chan: (Waker<A::Msg>, Inbox<A::Msg>),
) -> Result<(), TuiError>
where
    A::Msg: Send,
{
    run_looped(opts, chan, |theme, cols, rows| {
        Runtime::new(app, theme, cols, rows)
    })
}

/// The terminal side of [`run_with`] and [`driver::run`](crate::driver::run), for any
/// driver `make` builds from the resolved theme and the terminal size.
pub(crate) fn run_looped<L: Looped>(
    opts: RunOptions,
    chan: (Waker<L::Msg>, Inbox<L::Msg>),
    make: impl FnOnce(Theme, u16, u16) -> L,
) -> Result<(), TuiError>
where
    L::Msg: Send + 'static,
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
    // `try_init` enters raw mode and the alternate screen and installs ratatui's restoring
    // panic hook; its `Stdout` terminal is swapped for one writing through a `FrameWriter`.
    drop(ratatui::try_init()?);
    let viewport = if opts.fixed_viewport {
        let (w, h) = ratatui::crossterm::terminal::size()?;
        ratatui::Viewport::Fixed(Rect::new(0, 0, w, h))
    } else {
        ratatui::Viewport::Fullscreen
    };
    let hold = FrameHold::default();
    let mut term = ratatui::Terminal::with_options(
        CrosstermBackend::new(FrameWriter::new(std::io::stdout(), &hold)),
        ratatui::TerminalOptions { viewport },
    )?;
    let features = Features::from(&opts);
    install_panic_hook(features, opts.panic_hook);
    let res = features
        .enable()
        .and_then(|()| event_loop(&mut term, &hold, chan, make, theme, &opts, features));
    // Bytes still queued go out before the modes are switched off.
    let flushed = std::io::Write::flush(term.backend_mut());
    features.disable();
    let restored = ratatui::try_restore().and(flushed);
    res.and(restored.map_err(Into::into))
}

/// Whether the terminal answers the kitty keyboard protocol query (`CSI ? u`). Needs raw
/// mode (the terminal must not echo the reply); blocks until the terminal answers its
/// primary device attributes, which every terminal does. Do not call it while
/// [`run`]'s input thread reads; [`Runtime::kitty`] has the answer there.
///
/// # Errors
/// Terminal I/O failures.
pub fn kitty_keyboard_supported() -> Result<bool, TuiError> {
    Ok(ratatui::crossterm::terminal::supports_keyboard_enhancement()?)
}

/// Hands the terminal to `f` from code that owns its loop (or a view that must shell out):
/// leaves raw mode, the alternate screen and the modes `opts` switches on (mouse, paste,
/// focus, kitty flags, cursor shape), runs `f`, then restores them, even when `f` panics.
/// Inside [`run`] return [`Cmd::Suspend`] instead: the runtime's input thread must be
/// paused first, or it would steal the child's input. Redraw everything afterwards
/// (`terminal.clear()`), since the child painted over the screen.
pub fn suspend_terminal<R>(opts: &RunOptions, f: impl FnOnce() -> R) -> R {
    let features = Features::declared(opts);
    run_suspended(f, || leave_terminal(features), || enter_terminal(features))
}

/// Extra steps around [`suspend_terminal_with`], for a host whose own input reader must
/// stop while a child owns the terminal, or that draws without ratatui hiding the cursor.
///
/// ```
/// use cascivo_tui::runtime::SuspendHooks;
///
/// let hooks = SuspendHooks::new()
///     .before(|| { /* pause the input thread */ })
///     .after(|| { /* resume it, redraw */ })
///     .hide_cursor(true);
/// # let _ = hooks;
/// ```
#[derive(Default)]
pub struct SuspendHooks<'a> {
    before: Option<Box<dyn FnOnce() + 'a>>,
    after: Option<Box<dyn FnOnce() + 'a>>,
    hide_cursor: bool,
}

impl std::fmt::Debug for SuspendHooks<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SuspendHooks")
            .field("before", &self.before.is_some())
            .field("after", &self.after.is_some())
            .field("hide_cursor", &self.hide_cursor)
            .finish()
    }
}

impl<'a> SuspendHooks<'a> {
    /// No hooks; [`suspend_terminal_with`] then behaves as [`suspend_terminal`].
    pub fn new() -> Self {
        Self::default()
    }

    /// Runs `f` before the terminal is left (pause an input reader here).
    #[must_use]
    pub fn before(mut self, f: impl FnOnce() + 'a) -> Self {
        self.before = Some(Box::new(f));
        self
    }

    /// Runs `f` after the terminal is taken back, also when the closure panicked (resume
    /// the reader, force a full redraw).
    #[must_use]
    pub fn after(mut self, f: impl FnOnce() + 'a) -> Self {
        self.after = Some(Box::new(f));
        self
    }

    /// Hides the cursor again on re-entry (leaving shows it for the child).
    #[must_use]
    pub fn hide_cursor(mut self, on: bool) -> Self {
        self.hide_cursor = on;
        self
    }
}

/// [`suspend_terminal`] with [`SuspendHooks`]: `before`, leave, `f`, enter (hiding the
/// cursor when asked), `after`. Enter and `after` run even when `f` panics, which then
/// resumes.
pub fn suspend_terminal_with<R>(
    opts: &RunOptions,
    hooks: SuspendHooks<'_>,
    f: impl FnOnce() -> R,
) -> R {
    use ratatui::crossterm::{cursor::Hide, execute};
    let features = Features::declared(opts);
    run_hooked(
        hooks,
        f,
        || leave_terminal(features),
        |hide| {
            enter_terminal(features);
            if hide {
                let _ = execute!(std::io::stdout(), Hide);
            }
        },
    )
}

/// [`run_suspended`] between the hooks; `enter` gets the `hide_cursor` flag.
fn run_hooked<R>(
    hooks: SuspendHooks<'_>,
    f: impl FnOnce() -> R,
    leave: impl FnOnce(),
    enter: impl FnOnce(bool),
) -> R {
    let SuspendHooks {
        before,
        after,
        hide_cursor,
    } = hooks;
    if let Some(b) = before {
        b();
    }
    let res = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        run_suspended(f, leave, || enter(hide_cursor))
    }));
    if let Some(a) = after {
        a();
    }
    match res {
        Ok(r) => r,
        Err(p) => std::panic::resume_unwind(p),
    }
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
            kitty: o.kitty_keyboard
                && ratatui::crossterm::terminal::supports_keyboard_enhancement().unwrap_or(false),
            ..Self::declared(o)
        }
    }
}

impl Features {
    /// The modes as `o` asks for them, without querying the terminal.
    fn declared(o: &RunOptions) -> Self {
        Self {
            mouse: o.mouse,
            paste: o.paste,
            focus: o.focus_events,
            kitty: o.kitty_keyboard,
        }
    }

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
}

type PanicHook = Box<dyn Fn(&std::panic::PanicHookInfo<'_>) + Sync + Send + 'static>;

/// Without this a panic would leave the terminal reporting mouse moves into the shell.
fn install_panic_hook(features: Features, filter: Option<PanicFilter>) {
    let prev = std::panic::take_hook();
    std::panic::set_hook(panic_hook(
        move || {
            features.disable();
            let mut out = std::io::stdout();
            let _ = reset_cursor_shape(&mut out);
        },
        filter,
        prev,
        |text| {
            let _ = ratatui::try_restore();
            eprintln!("{text}");
        },
    ));
}

/// Runs `restore`, then either the previous hook (no filter) or `print` with the filtered
/// panic text (the previous hook would print the unfiltered one, so it is skipped).
fn panic_hook(
    restore: impl Fn() + Sync + Send + 'static,
    filter: Option<PanicFilter>,
    prev: PanicHook,
    print: impl Fn(&str) + Sync + Send + 'static,
) -> PanicHook {
    Box::new(move |info| {
        restore();
        match filter {
            Some(f) => print(&f(&crate::term::panic_text(info))),
            None => prev(info),
        }
    })
}

/// Runs `task` on a new thread and sends its result into the loop.
fn spawn_task<M: Send + 'static>(task: Task<M>, waker: Waker<M>) {
    // A send fails only once the loop has exited; the result is then unwanted.
    std::thread::spawn(move || {
        let _ = waker.send(task());
    });
}

/// Lets the loop stop the input thread from reading stdin while a child owns the terminal.
struct InputGate {
    paused: std::sync::atomic::AtomicBool,
    parked: std::sync::atomic::AtomicBool,
    /// The reader's poll interval ([`RunOptions::input_poll`]).
    poll: Duration,
}

impl InputGate {
    fn new(poll: Duration) -> Self {
        Self {
            paused: std::sync::atomic::AtomicBool::new(false),
            parked: std::sync::atomic::AtomicBool::new(false),
            poll,
        }
    }

    /// Returns once the input thread is idle (at most one poll interval later), or after
    /// four intervals if it never parks.
    fn pause(&self) {
        use std::sync::atomic::Ordering;
        self.paused.store(true, Ordering::SeqCst);
        let until = Instant::now() + self.poll * 4;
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
fn run_suspended<R>(f: impl FnOnce() -> R, leave: impl FnOnce(), enter: impl FnOnce()) -> R {
    leave();
    let res = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f));
    enter();
    match res {
        Ok(r) => r,
        Err(p) => std::panic::resume_unwind(p),
    }
}

/// Gives the terminal back to the shell: modes off, cooked mode, main screen, cursor shown.
fn leave_terminal(features: Features) {
    use ratatui::crossterm::{cursor::Show, execute, terminal};
    features.disable();
    let mut out = std::io::stdout();
    let _ = execute!(
        out,
        ratatui::crossterm::style::Print(CURSOR_SHAPE_RESET),
        Show,
        terminal::LeaveAlternateScreen
    );
    let _ = terminal::disable_raw_mode();
}

/// Takes the terminal back after [`leave_terminal`]. Best effort, like `disable`.
fn enter_terminal(features: Features) {
    use ratatui::crossterm::{execute, terminal};
    let _ = terminal::enable_raw_mode();
    let _ = execute!(std::io::stdout(), terminal::EnterAlternateScreen);
    let _ = features.enable();
}

/// How long the input thread blocks in one `poll` by default, so it notices the loop has
/// ended ([`RunOptions::input_poll`]).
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
            let inc = match event::poll(gate.poll) {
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

/// The loop's terminal: crossterm over a [`FrameWriter`], so a frame is one write.
type LoopTerminal = ratatui::Terminal<CrosstermBackend<FrameWriter<std::io::Stdout>>>;

/// Writes one frame: `body` draws through `term`; with `sync` it sits inside a DEC 2026
/// synchronized update. Everything is queued and flushed once, after the end marker (which
/// is written even when `body` fails, so the terminal is not left mid-update).
fn write_frame<B: ratatui::backend::Backend + std::io::Write>(
    term: &mut ratatui::Terminal<B>,
    hold: &FrameHold,
    sync: bool,
    body: impl FnOnce(&mut ratatui::Terminal<B>) -> std::io::Result<()>,
) -> std::io::Result<()> {
    use ratatui::crossterm::queue;
    use ratatui::crossterm::terminal::{BeginSynchronizedUpdate, EndSynchronizedUpdate};
    hold.set(true);
    let mut res = if sync {
        queue!(term.backend_mut(), BeginSynchronizedUpdate)
    } else {
        Ok(())
    };
    res = res.and_then(|()| body(term));
    if sync {
        res = res.and(queue!(term.backend_mut(), EndSynchronizedUpdate));
    }
    hold.set(false);
    let flushed = std::io::Write::flush(term.backend_mut());
    res.and(flushed)
}

fn event_loop<L: Looped>(
    term: &mut LoopTerminal,
    hold: &FrameHold,
    (waker, Inbox(rx)): (Waker<L::Msg>, Inbox<L::Msg>),
    make: impl FnOnce(Theme, u16, u16) -> L,
    theme: Theme,
    opts: &RunOptions,
    features: Features,
) -> Result<(), TuiError>
where
    L::Msg: Send + 'static,
{
    use ratatui::crossterm::execute;
    use ratatui::crossterm::style::Print;
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};
    let tick_rate = opts.tick_rate;
    let clock = Instant::now();
    let sz = term.size()?;
    let mut rt = make(theme, sz.width, sz.height);
    let core = rt.core_mut();
    core.kitty = features.kitty;
    core.pass_ctrl_c = opts.pass_ctrl_c;
    core.draw_hook.clone_from(&opts.draw_hook);
    if let Some(on) = opts.hover {
        core.motion = Some(on);
    }
    rt.connect(waker.clone());
    let stop = Arc::new(AtomicBool::new(false));
    let gate = Arc::new(InputGate::new(opts.input_poll()));
    spawn_input(waker.tx.clone(), Arc::clone(&stop), Arc::clone(&gate));
    // What the terminal currently has, so a mode is written only when it changes.
    // `EnableMouseCapture` turns motion reports on.
    let mut motion = true;
    let mut shape: Option<(CursorShape, bool)> = None;
    let res = (|| {
        let mut out = rt.start(clock.elapsed());
        let mut owed = true;
        let mut last_draw: Option<Duration> = None;
        while !out.quit {
            for task in std::mem::take(&mut rt.core_mut().tasks) {
                spawn_task(task, waker.clone());
            }
            let want = rt.core().motion.unwrap_or(true);
            if features.mouse && want != motion {
                let seq = if want { "\x1b[?1003h" } else { "\x1b[?1003l" };
                execute!(term.backend_mut(), Print(seq))?;
                motion = want;
            }
            let suspends = std::mem::take(&mut rt.core_mut().suspends);
            if !suspends.is_empty() {
                write_emitted(
                    term.backend_mut(),
                    std::mem::take(&mut rt.core_mut().emitted),
                )?;
                gate.pause();
                let mut back = Vec::new();
                for h in suspends {
                    let r = run_suspended(
                        || h.run(),
                        || leave_terminal(features),
                        || enter_terminal(features),
                    );
                    back.extend(r);
                }
                gate.resume();
                // `enter_terminal` re-enabled motion reports and the user's cursor shape.
                motion = true;
                shape = None;
                if opts.fixed_viewport {
                    // The child may have seen a resize the paused input thread never read.
                    let sz = ratatui::crossterm::terminal::size()?;
                    rt.core_mut().size = sz;
                }
                term.clear()?;
                owed = true;
                for m in back {
                    if out.quit {
                        break;
                    }
                    let o = rt.message(m, clock.elapsed());
                    out.quit |= o.quit;
                }
                continue;
            }
            if owed && crate::term::frame_wait(last_draw, clock.elapsed(), opts.min_frame).is_none()
            {
                let began = Instant::now();
                write_frame(term, hold, opts.sync_updates, |term| {
                    if opts.fixed_viewport {
                        sync_viewport(term, rt.core().size)?;
                    }
                    term.draw(|f| {
                        let area = f.area();
                        // Infallible: errors are painted as a panel.
                        rt.draw(area, f.buffer_mut());
                        if let Some((x, y)) = rt.core().cursor {
                            f.set_cursor_position((x, y));
                        }
                    })?;
                    if rt.core().cursor_shape != shape {
                        shape = rt.core().cursor_shape;
                        match shape {
                            Some((s, blink)) => set_cursor_shape(term.backend_mut(), s, blink)?,
                            None => reset_cursor_shape(term.backend_mut())?,
                        }
                    }
                    Ok(())
                })?;
                let fs = rt.core_mut().frame_done(began, Instant::now());
                if let Some(h) = &opts.frame_hook {
                    h.call(fs);
                }
                owed = false;
                last_draw = Some(clock.elapsed());
            }
            write_emitted(
                term.backend_mut(),
                std::mem::take(&mut rt.core_mut().emitted),
            )?;
            let now = clock.elapsed();
            let frame = if owed {
                crate::term::frame_wait(last_draw, now, opts.min_frame)
            } else {
                None
            };
            let wait = [
                rt.core().next_deadline().map(|d| d.saturating_sub(now)),
                tick_rate,
                frame,
            ]
            .into_iter()
            .flatten()
            .min()
            .unwrap_or(Duration::from_secs(3600));
            out = match rx.recv_timeout(wait) {
                Ok(first) => drain(&mut rt, first, &rx, || clock.elapsed())?,
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    rt.core_mut().stats.wakes += 1;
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
            owed |= out.redraw;
        }
        // Bytes queued by the update that quit still go out, before the terminal is restored.
        write_emitted(
            term.backend_mut(),
            std::mem::take(&mut rt.core_mut().emitted),
        )?;
        Ok(())
    })();
    stop.store(true, Ordering::Relaxed);
    if shape.is_some() {
        let _ = reset_cursor_shape(&mut std::io::stdout());
    }
    res
}

/// Resizes a fixed viewport to `size` when it differs (a full-screen one resizes itself).
fn sync_viewport<B: ratatui::backend::Backend>(
    term: &mut ratatui::Terminal<B>,
    (w, h): (u16, u16),
) -> Result<(), B::Error> {
    let area = Rect::new(0, 0, w, h);
    if term.get_frame().area() != area {
        term.resize(area)?;
    }
    Ok(())
}

/// Writes [`Cmd::Emit`] bytes in order and flushes.
fn write_emitted(out: &mut impl std::io::Write, bytes: Vec<Vec<u8>>) -> std::io::Result<()> {
    if bytes.is_empty() {
        return Ok(());
    }
    for b in bytes {
        out.write_all(&b)?;
    }
    out.flush()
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

    #[test]
    fn run_suspended_returns_the_closure_value() {
        let log = std::cell::RefCell::new(Vec::new());
        let v = run_suspended(
            || {
                log.borrow_mut().push("f");
                42
            },
            || log.borrow_mut().push("leave"),
            || log.borrow_mut().push("enter"),
        );
        assert_eq!(v, 42);
        assert_eq!(*log.borrow(), ["leave", "f", "enter"]);
    }

    #[test]
    fn suspend_hooks_wrap_leave_and_enter_even_on_panic() {
        use std::cell::RefCell;
        let log = RefCell::new(Vec::new());
        let push = |s: &str| log.borrow_mut().push(s.to_owned());
        let hooks = SuspendHooks::new()
            .before(|| push("before"))
            .after(|| push("after"))
            .hide_cursor(true);
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            run_hooked(
                hooks,
                || -> () {
                    push("child");
                    panic!("child failed")
                },
                || push("leave"),
                |hide| push(if hide { "enter+hide" } else { "enter" }),
            )
        }));
        assert!(r.is_err());
        assert_eq!(
            *log.borrow(),
            ["before", "leave", "child", "enter+hide", "after"]
        );
        let n = run_hooked(SuspendHooks::new(), || 7, || {}, |hide| assert!(!hide));
        assert_eq!(n, 7);
    }

    #[test]
    fn declared_features_do_not_query_the_terminal() {
        let o = RunOptions {
            mouse: true,
            kitty_keyboard: true,
            ..RunOptions::default()
        };
        let f = Features::declared(&o);
        assert!(f.mouse && f.kitty && !f.paste && !f.focus);
    }

    #[test]
    fn panic_hook_filters_the_text_and_skips_the_default_report() {
        use std::sync::{Arc, Mutex};
        let printed = Arc::new(Mutex::new(Vec::<String>::new()));
        let restored = Arc::new(Mutex::new(0));
        let prev_called = Arc::new(Mutex::new(false));
        let (p, r, c) = (
            Arc::clone(&printed),
            Arc::clone(&restored),
            Arc::clone(&prev_called),
        );
        let redact: PanicFilter = |t| t.replace("hunter2", "***");
        let hook = panic_hook(
            move || *r.lock().unwrap() += 1,
            Some(redact),
            Box::new(move |_| *c.lock().unwrap() = true),
            move |t| p.lock().unwrap().push(t.to_owned()),
        );
        // Only this test's thread goes through the filter; other tests may panic meanwhile.
        let prev = std::panic::take_hook();
        let hook: PanicHook = Box::new(move |info| {
            if std::thread::current().name() == Some("panic-filter-362") {
                hook(info);
            }
        });
        std::panic::set_hook(hook);
        let res = std::thread::Builder::new()
            .name("panic-filter-362".into())
            .spawn(|| panic!("token hunter2"))
            .unwrap()
            .join();
        std::panic::set_hook(prev);
        assert!(res.is_err());
        let printed = printed.lock().unwrap();
        assert_eq!(printed.len(), 1);
        assert!(printed[0].contains("token ***"), "{}", printed[0]);
        assert!(printed[0].contains("thread 'panic-filter-362' panicked at"));
        assert_eq!(*restored.lock().unwrap(), 1);
        assert!(!*prev_called.lock().unwrap());
    }

    struct Copier(Vec<u32>);
    impl App for Copier {
        type Msg = u32;
        fn update(&mut self, m: u32) -> Cmd<u32> {
            self.0.push(m);
            match m {
                1 => Cmd::batch([
                    Cmd::suspend_map(|| 20, |n: u32| n + 1),
                    Cmd::suspend(|| {}),
                    Cmd::suspend_map(|| (), |()| 30),
                ]),
                _ => Cmd::None,
            }
        }
        fn view(&self) -> Node<u32> {
            col("", [text("x").into()])
        }
        fn keys(&self) -> Keymap<u32> {
            Keymap::new().bind("ctrl+c", "copy", 9)
        }
    }

    #[test]
    fn ctrl_c_quits_unless_passed_and_handled() {
        let ctrl_c = || special(KeyCode::Char('c'), KeyModifiers::CONTROL);
        // Default: quits before the keymap sees it.
        let mut r = Runtime::new(Copier(Vec::new()), Theme::default(), 20, 5);
        drawn_any(&mut r);
        assert!(r.step(ctrl_c(), T0).quit);
        assert!(r.app().0.is_empty());
        // Passed and bound: the app gets it and the loop keeps running.
        let mut r = Runtime::new(Copier(Vec::new()), Theme::default(), 20, 5);
        r.set_pass_ctrl_c(true);
        drawn_any(&mut r);
        assert!(!r.step(ctrl_c(), T0).quit);
        assert_eq!(r.app().0, [9]);
        // Passed but unbound: still quits.
        let mut r = rt(Rec::default());
        r.set_pass_ctrl_c(true);
        drawn(&mut r);
        assert!(r.step(ctrl_c(), T0).quit);
    }

    fn drawn_any<A: App>(r: &mut Runtime<A>) {
        let area = Rect::new(0, 0, 20, 5);
        r.draw(area, &mut Buffer::empty(area)).unwrap();
    }

    #[test]
    fn suspend_map_results_reach_update_in_order() {
        let mut t = crate::TestApp::new(Copier(Vec::new()), 20, 5);
        t.send(1);
        assert_eq!(t.app().0, [1, 21, 30]);
    }

    #[test]
    fn take_suspends_leaves_mapped_handovers_queued() {
        let mut r = Runtime::new(Copier(Vec::new()), Theme::default(), 20, 5);
        r.apply(Cmd::Msg(1), T0);
        assert_eq!(r.take_suspends().len(), 1);
        let hs = r.take_handovers();
        assert_eq!(
            hs.into_iter()
                .map(crate::app::Handover::run)
                .collect::<Vec<_>>(),
            [Some(21), Some(30)]
        );
        r.apply(Cmd::Msg(1), T0);
        let hs = r.take_handovers();
        assert!(matches!(
            hs[..],
            [
                crate::app::Handover::Map(_),
                crate::app::Handover::Run(_),
                crate::app::Handover::Map(_)
            ]
        ));
    }

    #[test]
    fn fixed_viewport_follows_the_known_size() {
        use ratatui::backend::TestBackend;
        let mut term = ratatui::Terminal::with_options(
            TestBackend::new(30, 10),
            ratatui::TerminalOptions {
                viewport: ratatui::Viewport::Fixed(Rect::new(0, 0, 30, 10)),
            },
        )
        .unwrap();
        // The backend grows, but a fixed viewport does not ask it.
        term.backend_mut().resize(40, 12);
        term.draw(|f| assert_eq!(f.area(), Rect::new(0, 0, 30, 10)))
            .unwrap();
        sync_viewport(&mut term, (40, 12)).unwrap();
        term.draw(|f| assert_eq!(f.area(), Rect::new(0, 0, 40, 12)))
            .unwrap();
        sync_viewport(&mut term, (40, 12)).unwrap();
        assert_eq!(term.get_frame().area(), Rect::new(0, 0, 40, 12));
    }

    #[test]
    fn frame_options_default_off() {
        let o = RunOptions::default();
        assert!(!o.pass_ctrl_c && !o.fixed_viewport && o.frame_hook.is_none());
    }

    #[test]
    fn input_poll_defaults_to_50ms_and_never_spins() {
        let ms = Duration::from_millis;
        assert_eq!(RunOptions::default().input_poll(), ms(50));
        let slow = RunOptions {
            input_poll: Some(ms(500)),
            ..RunOptions::default()
        };
        assert_eq!(slow.input_poll(), ms(500));
        let zero = RunOptions {
            input_poll: Some(Duration::ZERO),
            ..RunOptions::default()
        };
        assert_eq!(zero.input_poll(), ms(1));
    }

    #[test]
    fn input_gate_pause_waits_on_its_own_interval() {
        use std::sync::atomic::Ordering;
        let parked = InputGate::new(Duration::from_secs(60));
        parked.parked.store(true, Ordering::SeqCst);
        let t = Instant::now();
        parked.pause();
        assert!(t.elapsed() < Duration::from_secs(10));
        assert!(parked.paused.load(Ordering::SeqCst));
        // A reader that never parks: the pause gives up after four intervals.
        let stuck = InputGate::new(Duration::from_millis(5));
        let t = Instant::now();
        stuck.pause();
        assert!(t.elapsed() >= Duration::from_millis(20));
    }

    /// Counts `write` calls that reach the "terminal".
    #[derive(Default)]
    struct Tty {
        writes: usize,
        bytes: Vec<u8>,
    }

    impl std::io::Write for &mut Tty {
        fn write(&mut self, b: &[u8]) -> std::io::Result<usize> {
            self.writes += 1;
            self.bytes.extend_from_slice(b);
            Ok(b.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    fn fixed_term<'a>(
        tty: &'a mut Tty,
        hold: &FrameHold,
    ) -> ratatui::Terminal<CrosstermBackend<FrameWriter<&'a mut Tty>>> {
        ratatui::Terminal::with_options(
            CrosstermBackend::new(FrameWriter::new(tty, hold)),
            ratatui::TerminalOptions {
                viewport: ratatui::Viewport::Fixed(Rect::new(0, 0, 200, 60)),
            },
        )
        .unwrap()
    }

    #[test]
    fn a_frame_is_one_write_inside_the_sync_update() {
        let mut tty = Tty::default();
        let hold = FrameHold::default();
        let mut term = fixed_term(&mut tty, &hold);
        write_frame(&mut term, &hold, true, |term| {
            term.draw(|f| {
                let a = f.area();
                for y in a.top()..a.bottom() {
                    let s = Style::new().fg(Color::Rgb(1, y as u8, 3));
                    f.buffer_mut()
                        .set_string(0, y, "x".repeat(a.width.into()), s);
                }
                // A shown cursor: dropping the terminal then writes nothing more.
                f.set_cursor_position((0, 0));
            })?;
            crate::term::set_cursor_shape(term.backend_mut(), CursorShape::Bar, true)
        })
        .unwrap();
        drop(term);
        assert_eq!(tty.writes, 1);
        assert!(tty.bytes.starts_with(b"\x1b[?2026h"));
        assert!(tty.bytes.ends_with(b"\x1b[?2026l"));
        assert!(tty.bytes.len() > 200 * 60);
    }

    #[test]
    fn a_failed_frame_still_closes_the_sync_update() {
        let mut tty = Tty::default();
        let hold = FrameHold::default();
        let mut term = fixed_term(&mut tty, &hold);
        let res = write_frame(&mut term, &hold, true, |_| {
            Err(std::io::Error::other("boom"))
        });
        assert!(res.is_err());
        // Writes outside a frame (mode switches, emitted bytes) go straight out.
        write_emitted(term.backend_mut(), vec![b"emit".to_vec()]).unwrap();
        drop(term);
        assert_eq!(tty.writes, 2);
        assert_eq!(tty.bytes, b"\x1b[?2026h\x1b[?2026lemit");
    }
}
