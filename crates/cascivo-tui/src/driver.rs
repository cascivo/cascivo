//! A loop driver for an app with its own widget tree.
//!
//! [`Runtime`](crate::Runtime) drives a kit [`App`](crate::App) and its [`Node`](crate::Node)
//! tree. [`Driver`] drives anything that implements [`Surface`]: the app paints into a
//! [`Buffer`] however it likes and reports what it drew (hit map, focus ring, cursor), and
//! the driver supplies the rest of the loop: [`Cmd`] handling (ticks, tasks, [`Cmd::Emit`],
//! suspends, themes, focus moves), hover and mouse capture, click counting, focus on click
//! and `Tab`, [`LoopStats`] and the [`DrawHook`]. [`run`] puts a surface on the real
//! terminal with the same loop as [`run_with`](crate::run_with): frame pacing, sync updates,
//! cursor shape, panic restore.
//!
//! Both drivers share one core, so behaviour (command order, `MAX_CHAIN`, pacing) is the
//! same.

use std::time::{Duration, Instant};

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{Event, KeyCode, KeyEventKind, KeyModifiers, MouseEvent};
use ratatui::crossterm::event::{MouseButton, MouseEventKind};
use ratatui::layout::{Position, Rect};

use crate::app::{Cmd, Handover, Suspend, Task};
use crate::error::TuiError;
use crate::events::{ClickCounter, Hit, Mouse, hit_test};
use crate::focus::Focus;
use crate::runtime::{Inbox, MAX_CHAIN, RunOptions, StepOut, Waker};
use crate::term::{CursorShape, DrawHook, DrawPhase, FrameStats, LoopStats};
use crate::theme::Theme;

/// What [`Surface::render`] gets: the state the driver keeps for the app.
#[derive(Debug, Clone, Copy)]
pub struct DrawCx<'a> {
    /// The current theme (switched by [`Cmd::SetTheme`] and friends).
    pub theme: &'a Theme,
    /// The focused id, from the last frame's ring.
    pub focused: Option<&'a str>,
    /// The id under the pointer, from the last frame's hit map.
    pub hovered: Option<&'a str>,
}

/// What [`Surface::render`] drew, for routing the next events.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Painted {
    /// The hit map in paint order (topmost last); see [`hit_test`].
    pub hits: Vec<Hit>,
    /// The focus ring in `Tab` order. Leave out what a modal hides.
    pub focus: Vec<String>,
    /// Where to show the hardware cursor.
    pub cursor: Option<(u16, u16)>,
    /// The hardware cursor shape and blink.
    pub cursor_shape: Option<(CursorShape, bool)>,
}

/// What [`Surface::event`] gets besides the event.
#[derive(Debug, Clone, Copy)]
pub struct EventCx<'a> {
    /// The focused id (after a left press moved focus to the pressed target).
    pub focused: Option<&'a str>,
    /// The id under the pointer.
    pub hovered: Option<&'a str>,
    /// For a mouse event, the id it belongs to: the captured target of a drag or release,
    /// else the id under the pointer.
    pub target: Option<&'a str>,
    /// For a mouse event, the event as a node sees it: `area` is the target's
    /// [`Hit::inner`] (the screen when nothing is under the pointer), with the item under
    /// the pointer and the click count.
    pub mouse: Option<Mouse>,
}

/// An app with its own widget tree, driven by a [`Driver`].
///
/// ```
/// use cascivo_tui::driver::{DrawCx, Driver, EventCx, Painted, Surface};
/// use cascivo_tui::events::Hit;
/// use cascivo_tui::prelude::*;
/// use ratatui::buffer::Buffer;
/// use ratatui::crossterm::event::{Event, MouseButton, MouseEventKind};
/// use ratatui::layout::Rect;
/// use std::time::Duration;
///
/// struct Clicks(u32);
/// impl Surface for Clicks {
///     type Msg = ();
///     fn update(&mut self, (): ()) -> Cmd<()> {
///         self.0 += 1;
///         Cmd::none()
///     }
///     fn render(&mut self, area: Rect, buf: &mut Buffer, _: &DrawCx<'_>) -> Painted {
///         buf.set_string(0, 0, format!("clicks: {}", self.0), ratatui::style::Style::new());
///         let hit = Hit { id: "btn".into(), area, inner: area, item: None };
///         Painted { hits: vec![hit], focus: vec!["btn".into()], ..Painted::default() }
///     }
///     fn event(&mut self, ev: &Event, cx: &EventCx<'_>) -> Option<()> {
///         let click = matches!(ev, Event::Mouse(_)) && cx.mouse.is_some_and(|m| m.is_click());
///         (click && cx.target == Some("btn")).then_some(())
///     }
/// }
///
/// let mut d = Driver::new(Clicks(0), Theme::default(), 20, 1);
/// d.start(Duration::ZERO);
/// let mut buf = Buffer::empty(Rect::new(0, 0, 20, 1));
/// d.draw(buf.area, &mut buf);
/// let down = ratatui::crossterm::event::MouseEvent {
///     kind: MouseEventKind::Down(MouseButton::Left),
///     column: 3,
///     row: 0,
///     modifiers: ratatui::crossterm::event::KeyModifiers::NONE,
/// };
/// assert!(d.step(Event::Mouse(down), Duration::ZERO).redraw);
/// assert_eq!(d.surface().0, 1);
/// assert_eq!(d.focused(), Some("btn"));
/// ```
pub trait Surface {
    /// The app's message type.
    type Msg;

    /// Runs once before the first frame.
    fn init(&mut self) -> Cmd<Self::Msg> {
        Cmd::none()
    }

    /// Applies a message.
    fn update(&mut self, msg: Self::Msg) -> Cmd<Self::Msg>;

    /// Paints the screen into `buf` over `area` and reports what was drawn. May run twice
    /// per frame: again when focus moved while reconciling with the new ring.
    fn render(&mut self, area: Rect, buf: &mut Buffer, cx: &DrawCx<'_>) -> Painted;

    /// Maps an event to a message. Gets key presses (release and repeat are dropped;
    /// `ctrl+c` always quits before it), mouse events, pastes and terminal focus changes;
    /// resizes are handled by the driver. A key press left unhandled moves focus on `Tab`
    /// and `BackTab`.
    fn event(&mut self, ev: &Event, cx: &EventCx<'_>) -> Option<Self::Msg> {
        let _ = (ev, cx);
        None
    }

    /// Called with the starting theme's name, then after every theme switch.
    fn theme_changed(&mut self, name: &str) -> Cmd<Self::Msg> {
        let _ = name;
        Cmd::none()
    }

    /// Receives a [`Waker`] once the loop starts (see [`App::connect`](crate::App::connect)).
    fn connect(&mut self, waker: Waker<Self::Msg>) {
        let _ = waker;
    }
}

/// A callback a command makes into the app that owns the core.
pub(crate) enum Call<'a, M> {
    Update(M),
    ThemeChanged(&'a str),
    ToggleHelp,
}

/// A focus move requested by a [`Cmd`], applied once the next frame has built the ring.
#[derive(Debug, Clone, PartialEq, Eq)]
enum FocusReq {
    Id(String),
    Next,
    Prev,
}

/// Where the pointer went, for one mouse event.
pub(crate) struct Pointer {
    pub(crate) under: Option<String>,
    pub(crate) target: Option<String>,
    pub(crate) item: Option<usize>,
    pub(crate) clicks: u8,
    pub(crate) redraw: bool,
}

/// The loop state both drivers share: everything except the app and its tree.
pub(crate) struct Core<M> {
    pub(crate) focus: Focus,
    pub(crate) theme: Theme,
    pub(crate) size: (u16, u16),
    pub(crate) ring: Vec<String>,
    ticks: Vec<(Duration, M)>,
    focus_req: Vec<FocusReq>,
    pub(crate) tasks: Vec<Task<M>>,
    pub(crate) suspends: Vec<Handover<M>>,
    pub(crate) fault: Option<String>,
    pub(crate) quit: bool,
    pub(crate) hits: Vec<Hit>,
    pub(crate) cursor: Option<(u16, u16)>,
    pub(crate) cursor_shape: Option<(CursorShape, bool)>,
    pub(crate) hovered: Option<String>,
    capture: Option<String>,
    clicks: ClickCounter<(Option<String>, Option<usize>)>,
    pub(crate) emitted: Vec<Vec<u8>>,
    pub(crate) motion: Option<bool>,
    pub(crate) kitty: bool,
    pub(crate) stats: LoopStats,
    input_at: Option<Instant>,
    /// The input instant the last draw consumed, until [`frame_done`](Self::frame_done).
    drawn_input: Option<Instant>,
    pub(crate) draw_hook: Option<DrawHook>,
    pub(crate) pass_ctrl_c: bool,
}

impl<M> Core<M> {
    pub(crate) fn new(theme: Theme, cols: u16, rows: u16) -> Self {
        Self {
            focus: Focus::default(),
            theme,
            size: (cols, rows),
            ring: Vec::new(),
            ticks: Vec::new(),
            focus_req: Vec::new(),
            tasks: Vec::new(),
            suspends: Vec::new(),
            fault: None,
            quit: false,
            hits: Vec::new(),
            cursor: None,
            cursor_shape: None,
            hovered: None,
            capture: None,
            clicks: ClickCounter::new(),
            emitted: Vec::new(),
            motion: None,
            kitty: false,
            stats: LoopStats::default(),
            input_at: None,
            drawn_input: None,
            draw_hook: None,
            pass_ctrl_c: false,
        }
    }

    pub(crate) fn idle(&self) -> StepOut {
        StepOut {
            redraw: false,
            quit: self.quit,
        }
    }

    pub(crate) fn next_deadline(&self) -> Option<Duration> {
        self.ticks.iter().map(|(d, _)| *d).min()
    }

    /// Counts the event and starts its latency clock; `false` when it is a motion report
    /// the app switched off, which is dropped uncounted.
    pub(crate) fn admit(&mut self, ev: &Event) -> bool {
        if self.motion == Some(false)
            && matches!(ev, Event::Mouse(m) if m.kind == MouseEventKind::Moved)
        {
            return false;
        }
        self.stats.events += 1;
        if self.input_at.is_none() {
            self.input_at = Some(Instant::now());
        }
        true
    }

    /// Hover, capture, focus on a left press and the click count for one mouse event.
    /// `in_scope` hides hits a modal covers.
    pub(crate) fn pointer(
        &mut self,
        me: &MouseEvent,
        in_scope: impl Fn(&str) -> bool,
        now: Duration,
    ) -> Pointer {
        let at = |r: Rect| r.contains(Position::new(me.column, me.row));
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
        let clicks = self.clicks.count(me.kind, (target.clone(), item), now);
        Pointer {
            under,
            target,
            item,
            clicks,
            redraw,
        }
    }

    /// The inner rect of `id`'s own (not per-item) hit.
    pub(crate) fn inner(&self, id: &str) -> Option<Rect> {
        self.hits
            .iter()
            .rev()
            .find(|h| h.id == id && h.item.is_none())
            .map(|h| h.inner)
    }

    /// Removes and returns the ticks due at `now`, earliest first (ties in schedule order).
    pub(crate) fn due(&mut self, now: Duration) -> Cmd<M> {
        let mut due: Vec<(Duration, M)> = Vec::new();
        let mut i = 0;
        while i < self.ticks.len() {
            if self.ticks.get(i).is_some_and(|(d, _)| *d <= now) {
                due.push(self.ticks.remove(i));
            } else {
                i += 1;
            }
        }
        due.sort_by_key(|(d, _)| *d); // stable
        Cmd::Batch(due.into_iter().map(|(_, m)| Cmd::Msg(m)).collect())
    }

    /// Runs `cmd` to completion; `on` calls into the app. See
    /// [`Runtime::apply`](crate::Runtime::apply).
    pub(crate) fn apply(
        &mut self,
        cmd: Cmd<M>,
        now: Duration,
        on: &mut impl FnMut(Call<'_, M>) -> Cmd<M>,
    ) -> StepOut {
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
                        let next = self.switch_theme(t, on);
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
                        let next = self.switch_theme(t, on);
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
                    self.suspends.push(Handover::Run(f));
                    redraw = true;
                }
                Cmd::SuspendMap(f) => {
                    self.suspends.push(Handover::Map(f));
                    redraw = true;
                }
                Cmd::Emit(b) => self.emitted.push(b),
                Cmd::MouseMotion(on) => self.motion = Some(on),
                Cmd::ToggleHelp => {
                    let _ = on(Call::ToggleHelp);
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
                    let next = on(Call::Update(m));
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
    fn switch_theme(&mut self, t: &Theme, on: &mut impl FnMut(Call<'_, M>) -> Cmd<M>) -> Cmd<M> {
        self.theme = self.theme.carry_over(t).quantize(self.theme.depth());
        on(Call::ThemeChanged(t.name()))
    }

    /// Delivers the ticks due at `now`.
    pub(crate) fn poll_ticks(
        &mut self,
        now: Duration,
        on: &mut impl FnMut(Call<'_, M>) -> Cmd<M>,
    ) -> StepOut {
        let due = self.due(now);
        if self.quit {
            return StepOut {
                redraw: false,
                quit: true,
            };
        }
        self.apply(due, now, on)
    }

    /// Starts a frame: records the size and calls the draw hook.
    pub(crate) fn begin_draw(&mut self, area: Rect) -> Instant {
        if let Some(h) = &self.draw_hook {
            h.call(DrawPhase::Begin);
        }
        self.size = (area.width, area.height);
        Instant::now()
    }

    /// Ends a frame: stats and the draw hook.
    pub(crate) fn end_draw(&mut self, began: Instant) {
        let took = began.elapsed();
        let s = &mut self.stats;
        s.draws += 1;
        s.last_draw = took;
        s.max_draw = s.max_draw.max(took);
        s.total_draw += took;
        self.drawn_input = self.input_at.take();
        if let Some(t) = self.drawn_input {
            let lat = t.elapsed();
            s.last_latency = Some(lat);
            s.max_latency = s.max_latency.max(lat);
        }
        if let Some(h) = &self.draw_hook {
            h.call(DrawPhase::End(took));
        }
    }

    /// Adopts the new ring and applies the queued focus moves; `true` when focus changed,
    /// so the frame must be painted again for the focus style to show.
    /// The plain [`Cmd::Suspend`] closures; [`Cmd::SuspendMap`] ones stay queued.
    pub(crate) fn take_suspends(&mut self) -> Vec<Suspend> {
        let (plain, rest): (Vec<_>, Vec<_>) = std::mem::take(&mut self.suspends)
            .into_iter()
            .partition(|h| matches!(h, Handover::Run(_)));
        self.suspends = rest;
        plain
            .into_iter()
            .filter_map(|h| match h {
                Handover::Run(f) => Some(f),
                Handover::Map(_) => None,
            })
            .collect()
    }

    /// See [`Driver::frame_done`].
    pub(crate) fn frame_done(&mut self, began: Instant, flushed: Instant) -> FrameStats {
        let render = self.stats.last_draw;
        FrameStats {
            render,
            flush: flushed
                .saturating_duration_since(began)
                .saturating_sub(render),
            latency: self
                .drawn_input
                .take()
                .map(|t| flushed.saturating_duration_since(t)),
        }
    }

    pub(crate) fn reconcile(&mut self, ring: Vec<String>) -> bool {
        self.ring = ring;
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
        self.focus.current() != before.as_deref()
    }

    /// Forgets the last frame's layers (the error panel has none).
    pub(crate) fn clear_layers(&mut self) {
        self.ring.clear();
        self.hits.clear();
        self.cursor = None;
        self.cursor_shape = None;
    }
}

/// What the terminal loop needs from a driver (the kit [`Runtime`](crate::Runtime) or a
/// [`Driver`]).
pub(crate) trait Looped {
    type Msg;
    fn core(&self) -> &Core<Self::Msg>;
    fn core_mut(&mut self) -> &mut Core<Self::Msg>;
    fn connect(&mut self, waker: Waker<Self::Msg>);
    fn start(&mut self, now: Duration) -> StepOut;
    fn step(&mut self, ev: Event, now: Duration) -> StepOut;
    fn message(&mut self, msg: Self::Msg, now: Duration) -> StepOut;
    fn poll_ticks(&mut self, now: Duration) -> StepOut;
    fn draw(&mut self, area: Rect, buf: &mut Buffer);
}

/// A [`Surface`] plus focus, hover, theme and pending commands; everything except the
/// terminal. The lower-level counterpart of [`Runtime`](crate::Runtime).
///
/// Call [`start`](Self::start), then alternate [`draw`](Self::draw) and
/// [`step`](Self::step) / [`message`](Self::message) / [`poll_ticks`](Self::poll_ticks).
/// After a step, take [`take_tasks`](Self::take_tasks), [`take_suspends`](Self::take_suspends)
/// and [`take_emitted`](Self::take_emitted) and act on them, or hand the surface to [`run`].
pub struct Driver<S: Surface> {
    surface: S,
    core: Core<S::Msg>,
}

impl<S: Surface> Driver<S> {
    /// A driver for `surface` at `cols` x `rows`.
    pub fn new(surface: S, theme: Theme, cols: u16, rows: u16) -> Self {
        Self {
            surface,
            core: Core::new(theme, cols, rows),
        }
    }

    /// The app.
    pub fn surface(&self) -> &S {
        &self.surface
    }

    /// The app, mutably.
    pub fn surface_mut(&mut self) -> &mut S {
        &mut self.surface
    }

    /// Runs [`Surface::theme_changed`] with the starting theme, then [`Surface::init`].
    pub fn start(&mut self, now: Duration) -> StepOut {
        let told = self.surface.theme_changed(self.core.theme.name());
        let init = self.surface.init();
        self.apply(Cmd::Batch(vec![told, init]), now)
    }

    /// Runs `cmd` to completion at time `now` (as [`Runtime::apply`](crate::Runtime::apply);
    /// [`Cmd::ToggleHelp`] does nothing here).
    pub fn apply(&mut self, cmd: Cmd<S::Msg>, now: Duration) -> StepOut {
        let s = &mut self.surface;
        self.core.apply(cmd, now, &mut |c| match c {
            Call::Update(m) => s.update(m),
            Call::ThemeChanged(n) => s.theme_changed(n),
            Call::ToggleHelp => Cmd::none(),
        })
    }

    /// Delivers `msg` to [`Surface::update`].
    pub fn message(&mut self, msg: S::Msg, now: Duration) -> StepOut {
        self.apply(Cmd::Msg(msg), now)
    }

    /// Delivers every tick due at `now`.
    pub fn poll_ticks(&mut self, now: Duration) -> StepOut {
        let s = &mut self.surface;
        self.core.poll_ticks(now, &mut |c| match c {
            Call::Update(m) => s.update(m),
            Call::ThemeChanged(n) => s.theme_changed(n),
            Call::ToggleHelp => Cmd::none(),
        })
    }

    /// Feeds one terminal event at time `now` (see [`Surface::event`]).
    pub fn step(&mut self, ev: Event, now: Duration) -> StepOut {
        if !self.core.admit(&ev) {
            return self.core.idle();
        }
        let mut redraw = false;
        let mut mouse = None;
        let mut target = None;
        match &ev {
            Event::Resize(w, h) => {
                self.core.size = (*w, *h);
                return StepOut {
                    redraw: true,
                    quit: self.core.quit,
                };
            }
            Event::Key(k) if k.kind != KeyEventKind::Press => return self.core.idle(),
            Event::Key(k)
                if is_ctrl_c(k) && (!self.core.pass_ctrl_c || self.core.fault.is_some()) =>
            {
                self.core.quit = true;
                return self.core.idle();
            }
            Event::Mouse(me) => {
                let p = self.core.pointer(me, |_| true, now);
                redraw = p.redraw;
                let screen = Rect::new(0, 0, self.core.size.0, self.core.size.1);
                let area = p.target.as_deref().and_then(|id| self.core.inner(id));
                mouse = Some(Mouse {
                    kind: me.kind,
                    column: me.column,
                    row: me.row,
                    modifiers: me.modifiers,
                    area: area.unwrap_or(screen),
                    item: p.item,
                    clicks: p.clicks,
                });
                target = p.target;
                let _ = p.under;
            }
            _ => {}
        }
        let cx = EventCx {
            focused: self.core.focus.current(),
            hovered: self.core.hovered.as_deref(),
            target: target.as_deref(),
            mouse,
        };
        let msg = self.surface.event(&ev, &cx);
        let mut out = match msg {
            Some(m) => self.message(m, now),
            None => match &ev {
                Event::Key(k) if is_ctrl_c(k) => {
                    self.core.quit = true;
                    self.core.idle()
                }
                Event::Key(k) if k.code == KeyCode::Tab && k.modifiers.is_empty() => {
                    self.core.focus.next(&self.core.ring);
                    StepOut {
                        redraw: true,
                        quit: self.core.quit,
                    }
                }
                Event::Key(k) if k.code == KeyCode::BackTab => {
                    self.core.focus.prev(&self.core.ring);
                    StepOut {
                        redraw: true,
                        quit: self.core.quit,
                    }
                }
                _ => self.core.idle(),
            },
        };
        out.redraw |= redraw;
        out
    }

    /// Paints the surface into `buf` over `area`, then reconciles focus with the new ring
    /// (painting again when focus moved, so the focus style shows). A fault (a message chain
    /// over `MAX_CHAIN`, an unknown theme) paints an error panel instead.
    pub fn draw(&mut self, area: Rect, buf: &mut Buffer) {
        let began = self.core.begin_draw(area);
        if let Some(m) = self.core.fault.clone() {
            self.core.clear_layers();
            crate::runtime::error_panel(&m, area, buf);
        } else {
            let mut p = self.paint(area, buf);
            if self.core.reconcile(std::mem::take(&mut p.focus)) {
                buf.reset();
                p = self.paint(area, buf);
            }
            let c = &mut self.core;
            (c.hits, c.cursor, c.cursor_shape) = (p.hits, p.cursor, p.cursor_shape);
        }
        self.core.end_draw(began);
    }

    fn paint(&mut self, area: Rect, buf: &mut Buffer) -> Painted {
        let cx = DrawCx {
            theme: &self.core.theme,
            focused: self.core.focus.current(),
            hovered: self.core.hovered.as_deref(),
        };
        self.surface.render(area, buf, &cx)
    }

    /// Takes the [`Cmd::Emit`] bytes queued since the last call, in command order.
    pub fn take_emitted(&mut self) -> Vec<Vec<u8>> {
        std::mem::take(&mut self.core.emitted)
    }

    /// Takes the [`Cmd::Task`]s to run.
    pub fn take_tasks(&mut self) -> Vec<Task<S::Msg>> {
        std::mem::take(&mut self.core.tasks)
    }

    /// Takes the queued [`Cmd::Suspend`] closures.
    pub fn take_suspends(&mut self) -> Vec<Suspend> {
        self.core.take_suspends()
    }

    /// Takes the queued [`Cmd::Suspend`] and [`Cmd::SuspendMap`] closures, in command order.
    /// Run each with the terminal handed over and feed a returned message back with
    /// [`message`](Self::message).
    pub fn take_handovers(&mut self) -> Vec<Handover<S::Msg>> {
        std::mem::take(&mut self.core.suspends)
    }

    /// Lets the surface see `ctrl+c` first ([`RunOptions::pass_ctrl_c`]): the driver quits
    /// only when [`Surface::event`] returns `None` for it.
    pub fn set_pass_ctrl_c(&mut self, on: bool) {
        self.core.pass_ctrl_c = on;
    }

    /// The [`FrameStats`] of the last [`draw`](Self::draw) once its frame is flushed: `began`
    /// is when the terminal write started (before `draw`), `flushed` when it ended. The input
    /// latency is reported once per input. [`run`] calls this for
    /// [`RunOptions::frame_hook`].
    pub fn frame_done(&mut self, began: Instant, flushed: Instant) -> FrameStats {
        self.core.frame_done(began, flushed)
    }

    /// The earliest pending tick.
    pub fn next_deadline(&self) -> Option<Duration> {
        self.core.next_deadline()
    }

    /// Mouse motion reporting as [`Cmd::MouseMotion`] last set it.
    pub fn mouse_motion(&self) -> Option<bool> {
        self.core.motion
    }

    /// Sets mouse motion reporting (`false` drops motion events in [`step`](Self::step)).
    pub fn set_mouse_motion(&mut self, on: bool) {
        self.core.motion = Some(on);
    }

    /// Loop counters.
    pub fn stats(&self) -> LoopStats {
        self.core.stats
    }

    /// Installs (or removes) the draw probe.
    pub fn set_draw_hook(&mut self, hook: Option<DrawHook>) {
        self.core.draw_hook = hook;
    }

    /// The focused id.
    pub fn focused(&self) -> Option<&str> {
        self.core.focus.current()
    }

    /// The focus ring of the last frame.
    pub fn ring(&self) -> &[String] {
        &self.core.ring
    }

    /// The id under the pointer.
    pub fn hovered(&self) -> Option<&str> {
        self.core.hovered.as_deref()
    }

    /// The hit map of the last frame.
    pub fn hits(&self) -> &[Hit] {
        &self.core.hits
    }

    /// The topmost hit at `(column, row)` in the last frame.
    pub fn hit_at(&self, column: u16, row: u16) -> Option<&Hit> {
        hit_test(&self.core.hits, column, row)
    }

    /// The hardware cursor of the last frame.
    pub fn cursor(&self) -> Option<(u16, u16)> {
        self.core.cursor
    }

    /// The hardware cursor shape of the last frame.
    pub fn cursor_shape(&self) -> Option<(CursorShape, bool)> {
        self.core.cursor_shape
    }

    /// The current theme.
    pub fn theme(&self) -> &Theme {
        &self.core.theme
    }

    /// The terminal size.
    pub fn size(&self) -> (u16, u16) {
        self.core.size
    }

    /// Whether the app asked to quit.
    pub fn quit_requested(&self) -> bool {
        self.core.quit
    }

    /// The fault that stopped processing (painted as an error panel).
    pub fn fault(&self) -> Option<&str> {
        self.core.fault.as_deref()
    }
}

impl<S: Surface> Looped for Driver<S> {
    type Msg = S::Msg;
    fn core(&self) -> &Core<S::Msg> {
        &self.core
    }
    fn core_mut(&mut self) -> &mut Core<S::Msg> {
        &mut self.core
    }
    fn connect(&mut self, waker: Waker<S::Msg>) {
        self.surface.connect(waker);
    }
    fn start(&mut self, now: Duration) -> StepOut {
        Driver::start(self, now)
    }
    fn step(&mut self, ev: Event, now: Duration) -> StepOut {
        Driver::step(self, ev, now)
    }
    fn message(&mut self, msg: S::Msg, now: Duration) -> StepOut {
        Driver::message(self, msg, now)
    }
    fn poll_ticks(&mut self, now: Duration) -> StepOut {
        Driver::poll_ticks(self, now)
    }
    fn draw(&mut self, area: Rect, buf: &mut Buffer) {
        Driver::draw(self, area, buf);
    }
}

/// Runs `surface` full-screen with the loop [`run_with`](crate::run_with) uses (theme,
/// mouse, paste, kitty keyboard, hover, pacing, sync updates, panic filter and draw hook
/// from `opts`).
///
/// # Errors
/// Terminal I/O failures, or an unknown theme name. The terminal is restored on every exit
/// path.
pub fn run<S: Surface>(surface: S, opts: RunOptions) -> Result<(), TuiError>
where
    S::Msg: Send + 'static,
{
    crate::runtime::run_looped(opts, crate::runtime::inbox(), |theme, cols, rows| {
        Driver::new(surface, theme, cols, rows)
    })
}

/// [`run`] on a [`Waker`] and [`Inbox`] made before the loop
/// ([`inbox`](crate::runtime::inbox)), so work started before the first frame can send; the
/// surface still gets a waker in [`Surface::connect`].
///
/// # Errors
/// As [`run`].
pub fn run_with_inbox<S: Surface>(
    surface: S,
    opts: RunOptions,
    chan: (Waker<S::Msg>, Inbox<S::Msg>),
) -> Result<(), TuiError>
where
    S::Msg: Send + 'static,
{
    crate::runtime::run_looped(opts, chan, |theme, cols, rows| {
        Driver::new(surface, theme, cols, rows)
    })
}

fn is_ctrl_c(k: &ratatui::crossterm::event::KeyEvent) -> bool {
    k.modifiers == KeyModifiers::CONTROL && matches!(k.code, KeyCode::Char('c' | 'C'))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::term::DrawPhase;
    use ratatui::crossterm::event::KeyEvent;
    use std::sync::{Arc, Mutex};

    #[derive(Debug, Clone, PartialEq)]
    enum M {
        Hit(String, u8),
        Emit,
        Tick,
        Motion(bool),
        Chain,
        Focus(&'static str),
    }

    #[derive(Default)]
    struct Two {
        log: Vec<String>,
        drew_focus: Vec<Option<String>>,
        drew_hover: Vec<Option<String>>,
    }

    impl Surface for Two {
        type Msg = M;
        fn update(&mut self, m: M) -> Cmd<M> {
            self.log.push(format!("{m:?}"));
            match m {
                M::Emit => Cmd::emit(b"\x07".to_vec()),
                M::Tick => Cmd::tick(10, M::Hit("tick".into(), 0)),
                M::Motion(on) => Cmd::MouseMotion(on),
                M::Chain => Cmd::Msg(M::Chain),
                M::Focus(id) => Cmd::Focus(id.into()),
                M::Hit(..) => Cmd::none(),
            }
        }
        fn render(&mut self, area: Rect, buf: &mut Buffer, cx: &DrawCx<'_>) -> Painted {
            self.drew_focus.push(cx.focused.map(str::to_owned));
            self.drew_hover.push(cx.hovered.map(str::to_owned));
            buf.set_string(area.x, area.y, "ab", ratatui::style::Style::new());
            let hit = |id: &str, x| Hit {
                id: id.into(),
                area: Rect::new(x, 0, 1, 1),
                inner: Rect::new(x, 0, 1, 1),
                item: None,
            };
            Painted {
                hits: vec![hit("a", 0), hit("b", 1)],
                focus: vec!["a".into(), "b".into()],
                cursor: Some((1, 0)),
                cursor_shape: Some((CursorShape::Bar, true)),
            }
        }
        fn event(&mut self, ev: &Event, cx: &EventCx<'_>) -> Option<M> {
            match ev {
                Event::Mouse(_) => {
                    let m = cx.mouse?;
                    m.is_click()
                        .then(|| M::Hit(cx.target.unwrap_or("-").into(), m.clicks))
                }
                Event::Key(k) if k.code == KeyCode::Char('e') => Some(M::Emit),
                Event::Key(k) if k.code == KeyCode::Char('t') => Some(M::Tick),
                Event::Key(k) if k.code == KeyCode::Char('x') => Some(M::Chain),
                Event::Key(k) if k.code == KeyCode::Char('m') => Some(M::Motion(false)),
                Event::Key(k) if k.code == KeyCode::Char('f') => Some(M::Focus("b")),
                _ => None,
            }
        }
    }

    fn drv() -> Driver<Two> {
        let mut d = Driver::new(Two::default(), Theme::default(), 4, 1);
        d.start(Duration::ZERO);
        draw(&mut d);
        d
    }

    fn draw(d: &mut Driver<Two>) -> Buffer {
        let mut b = Buffer::empty(Rect::new(0, 0, 4, 1));
        d.draw(b.area, &mut b);
        b
    }

    fn key(code: KeyCode) -> Event {
        Event::Key(KeyEvent::new(code, KeyModifiers::NONE))
    }

    fn mouse(kind: MouseEventKind, x: u16) -> Event {
        Event::Mouse(MouseEvent {
            kind,
            column: x,
            row: 0,
            modifiers: KeyModifiers::NONE,
        })
    }

    const DOWN: MouseEventKind = MouseEventKind::Down(MouseButton::Left);

    #[test]
    fn draw_records_the_apps_layers_and_focuses_the_first_ring_id() {
        let d = drv();
        assert_eq!(d.ring(), ["a", "b"]);
        assert_eq!(d.focused(), Some("a"));
        assert_eq!(d.cursor(), Some((1, 0)));
        assert_eq!(d.cursor_shape(), Some((CursorShape::Bar, true)));
        assert_eq!(d.hit_at(1, 0).map(|h| h.id.as_str()), Some("b"));
        // Focus moved from none to "a" while reconciling, so the frame was painted again.
        assert_eq!(d.surface().drew_focus, [None, Some("a".into())]);
    }

    #[test]
    fn tab_and_backtab_cycle_the_ring_when_the_app_leaves_them() {
        let mut d = drv();
        assert!(d.step(key(KeyCode::Tab), Duration::ZERO).redraw);
        assert_eq!(d.focused(), Some("b"));
        d.step(key(KeyCode::BackTab), Duration::ZERO);
        assert_eq!(d.focused(), Some("a"));
    }

    #[test]
    fn focus_cmd_applies_on_the_next_draw() {
        let mut d = drv();
        d.step(key(KeyCode::Char('f')), Duration::ZERO);
        assert_eq!(d.focused(), Some("a"));
        draw(&mut d);
        assert_eq!(d.focused(), Some("b"));
    }

    #[test]
    fn mouse_hovers_focuses_and_counts_clicks() {
        let mut d = drv();
        let o = d.step(mouse(MouseEventKind::Moved, 1), Duration::ZERO);
        assert!(o.redraw);
        assert_eq!(d.hovered(), Some("b"));
        draw(&mut d);
        assert_eq!(d.surface().drew_hover.last(), Some(&Some("b".into())));
        d.step(mouse(DOWN, 1), Duration::from_millis(0));
        d.step(mouse(DOWN, 1), Duration::from_millis(100));
        assert_eq!(d.focused(), Some("b"));
        assert_eq!(d.surface().log, ["Hit(\"b\", 1)", "Hit(\"b\", 2)"]);
    }

    #[test]
    fn drag_and_release_go_to_the_pressed_target() {
        struct Spy(Vec<(Option<String>, Rect)>);
        impl Surface for Spy {
            type Msg = ();
            fn update(&mut self, (): ()) -> Cmd<()> {
                Cmd::none()
            }
            fn render(&mut self, _: Rect, _: &mut Buffer, _: &DrawCx<'_>) -> Painted {
                Painted {
                    hits: vec![Hit {
                        id: "a".into(),
                        area: Rect::new(0, 0, 2, 1),
                        inner: Rect::new(1, 0, 1, 1),
                        item: None,
                    }],
                    ..Painted::default()
                }
            }
            fn event(&mut self, _: &Event, cx: &EventCx<'_>) -> Option<()> {
                if let Some(m) = cx.mouse {
                    self.0.push((cx.target.map(str::to_owned), m.area));
                }
                None
            }
        }
        let mut d = Driver::new(Spy(Vec::new()), Theme::default(), 4, 1);
        let mut b = Buffer::empty(Rect::new(0, 0, 4, 1));
        d.draw(b.area, &mut b);
        d.step(mouse(DOWN, 0), Duration::ZERO);
        d.step(
            mouse(MouseEventKind::Drag(MouseButton::Left), 3),
            Duration::ZERO,
        );
        d.step(
            mouse(MouseEventKind::Up(MouseButton::Left), 3),
            Duration::ZERO,
        );
        d.step(mouse(MouseEventKind::Moved, 3), Duration::ZERO);
        let inner = Rect::new(1, 0, 1, 1);
        let screen = Rect::new(0, 0, 4, 1);
        let a = Some("a".to_owned());
        assert_eq!(
            d.surface().0,
            [
                (a.clone(), inner),
                (a.clone(), inner),
                (a, inner),
                (None, screen)
            ]
        );
    }

    #[test]
    fn motion_off_drops_moves_uncounted() {
        let mut d = drv();
        d.step(key(KeyCode::Char('m')), Duration::ZERO);
        assert_eq!(d.mouse_motion(), Some(false));
        let events = d.stats().events;
        assert_eq!(
            d.step(mouse(MouseEventKind::Moved, 1), Duration::ZERO),
            StepOut::default()
        );
        assert_eq!(d.stats().events, events);
        assert_eq!(d.hovered(), None);
    }

    #[test]
    fn emit_tick_and_chain_use_the_shared_command_core() {
        let mut d = drv();
        d.step(key(KeyCode::Char('e')), Duration::ZERO);
        assert_eq!(d.take_emitted(), [b"\x07".to_vec()]);
        d.step(key(KeyCode::Char('t')), Duration::ZERO);
        assert_eq!(d.next_deadline(), Some(Duration::from_millis(10)));
        assert!(!d.poll_ticks(Duration::from_millis(9)).redraw);
        assert!(d.poll_ticks(Duration::from_millis(10)).redraw);
        assert_eq!(
            d.surface().log.last().map(String::as_str),
            Some("Hit(\"tick\", 0)")
        );
        d.step(key(KeyCode::Char('x')), Duration::ZERO);
        assert!(d.fault().is_some_and(|f| f.contains("message chain")));
        let b = draw(&mut d);
        assert!(crate::testing::buffer_text(&b).starts_with("casc"));
        assert_eq!(d.cursor(), None);
    }

    #[test]
    fn ctrl_c_quits_and_releases_are_ignored() {
        let mut d = drv();
        let mut rel = KeyEvent::new(KeyCode::Char('e'), KeyModifiers::NONE);
        rel.kind = KeyEventKind::Release;
        d.step(Event::Key(rel), Duration::ZERO);
        assert!(d.take_emitted().is_empty());
        let c = KeyEvent::new(KeyCode::Char('c'), KeyModifiers::CONTROL);
        assert!(d.step(Event::Key(c), Duration::ZERO).quit);
        assert!(d.quit_requested());
    }

    #[test]
    fn resize_stats_and_draw_hook() {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let s = Arc::clone(&seen);
        let mut d = drv();
        d.set_draw_hook(Some(DrawHook::new(move |p| {
            s.lock().unwrap().push(matches!(p, DrawPhase::Begin));
        })));
        assert!(d.step(Event::Resize(9, 3), Duration::ZERO).redraw);
        assert_eq!(d.size(), (9, 3));
        draw(&mut d);
        assert_eq!(d.stats().draws, 2);
        assert_eq!(d.stats().events, 1);
        assert_eq!(*seen.lock().unwrap(), [true, false]);
    }

    #[test]
    fn theme_cmds_switch_and_tell_the_surface() {
        struct T(Vec<String>);
        impl Surface for T {
            type Msg = ();
            fn update(&mut self, (): ()) -> Cmd<()> {
                Cmd::NextTheme
            }
            fn render(&mut self, _: Rect, _: &mut Buffer, _: &DrawCx<'_>) -> Painted {
                Painted::default()
            }
            fn theme_changed(&mut self, name: &str) -> Cmd<()> {
                self.0.push(name.to_owned());
                Cmd::none()
            }
        }
        let mut d = Driver::new(T(Vec::new()), Theme::default(), 4, 1);
        d.start(Duration::ZERO);
        d.message((), Duration::ZERO);
        let names = Theme::names();
        let start = Theme::default().name().to_owned();
        let i = names.iter().position(|n| *n == start).unwrap_or(0);
        let next = names[(i + 1) % names.len()];
        assert_eq!(d.surface().0, [start.as_str(), next]);
        assert_eq!(d.theme().name(), next);
    }

    struct Term(Vec<u8>, bool);
    impl Surface for Term {
        type Msg = u8;
        fn update(&mut self, m: u8) -> Cmd<u8> {
            self.0.push(m);
            Cmd::none()
        }
        fn render(&mut self, _: Rect, _: &mut Buffer, _: &DrawCx<'_>) -> Painted {
            Painted::default()
        }
        fn event(&mut self, ev: &Event, _: &EventCx<'_>) -> Option<u8> {
            // An embedded terminal forwards ctrl+c (0x03) while its child runs.
            (self.1 && is_ctrl_c_ev(ev)).then_some(3)
        }
    }

    fn is_ctrl_c_ev(ev: &Event) -> bool {
        matches!(ev, Event::Key(k) if is_ctrl_c(k))
    }

    fn ctrl_c() -> Event {
        Event::Key(KeyEvent::new(KeyCode::Char('c'), KeyModifiers::CONTROL))
    }

    #[test]
    fn ctrl_c_goes_to_the_surface_when_passed() {
        let mut d = Driver::new(Term(Vec::new(), true), Theme::default(), 4, 1);
        assert!(d.step(ctrl_c(), Duration::ZERO).quit);
        assert!(d.surface().0.is_empty());

        let mut d = Driver::new(Term(Vec::new(), true), Theme::default(), 4, 1);
        d.set_pass_ctrl_c(true);
        assert!(!d.step(ctrl_c(), Duration::ZERO).quit);
        assert_eq!(d.surface().0, [3]);
        d.surface_mut().1 = false;
        assert!(d.step(ctrl_c(), Duration::ZERO).quit);

        let mut d = Driver::new(Term(Vec::new(), true), Theme::default(), 4, 1);
        d.set_pass_ctrl_c(true);
        d.core.fault = Some("boom".into());
        assert!(d.step(ctrl_c(), Duration::ZERO).quit);
        assert!(d.surface().0.is_empty());
    }

    #[test]
    fn frame_done_reports_latency_once_per_input() {
        let mut d = drv();
        let began = Instant::now();
        draw(&mut d);
        let fs = d.frame_done(began, Instant::now());
        assert_eq!(fs.latency, None);
        assert_eq!(fs.render, d.stats().last_draw);

        d.step(key(KeyCode::Char('e')), Duration::ZERO);
        let input = Instant::now();
        let began = Instant::now();
        draw(&mut d);
        let flushed = began + d.stats().last_draw + Duration::from_millis(5);
        let fs = d.frame_done(began, flushed);
        assert_eq!(fs.flush, Duration::from_millis(5));
        assert!(fs.latency.is_some_and(|l| l >= flushed - input));
        assert_eq!(d.frame_done(began, flushed).latency, None);
    }

    #[test]
    fn inbox_holds_messages_sent_before_the_loop() {
        let (waker, inbox) = crate::runtime::inbox::<u8>();
        assert!(waker.send(7));
        let mut d = Driver::new(Term(Vec::new(), false), Theme::default(), 4, 1);
        d.start(Duration::ZERO);
        let first = inbox.0.try_recv().unwrap();
        let o = crate::runtime::drain(&mut d, first, &inbox.0, || Duration::ZERO).unwrap();
        assert!(o.redraw);
        assert_eq!(d.surface().0, [7]);
    }

    #[test]
    fn driver_handovers_keep_command_order() {
        let mut d = Driver::new(Term(Vec::new(), false), Theme::default(), 4, 1);
        d.apply(
            Cmd::batch([Cmd::suspend_map(|| 1, |n: u8| n + 1), Cmd::suspend(|| {})]),
            Duration::ZERO,
        );
        let hs = d.take_handovers();
        assert_eq!(
            hs.into_iter().map(Handover::run).collect::<Vec<_>>(),
            [Some(2), None]
        );
    }
}
