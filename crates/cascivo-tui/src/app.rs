//! The application contract: [`App`] and [`Cmd`].

use std::time::Duration;

use crate::events::Mouse;
use crate::help::HelpSection;
use crate::keys::{Dispatch, Keymap, Route, route};
use crate::node::Node;
use crate::runtime::Waker;
use ratatui::crossterm::event::{KeyEvent, MouseEvent};

/// A side effect requested by [`App::init`] or [`App::update`].
///
/// ```
/// use cascivo_tui::Cmd;
///
/// let c = Cmd::batch([Cmd::Msg(1), Cmd::tick(500, 2), Cmd::Quit]);
/// assert!(matches!(c, Cmd::Batch(v) if v.len() == 3));
/// ```
#[non_exhaustive]
pub enum Cmd<M> {
    /// Nothing.
    None,
    /// Stop the runtime after the current event is fully processed.
    Quit,
    /// Feed `M` straight back into [`App::update`] (chains are depth-limited).
    Msg(M),
    /// Run each command in order.
    Batch(Vec<Cmd<M>>),
    /// Deliver `M` to `update` once, after the duration.
    Tick(Duration, M),
    /// Switch to the named theme on the next draw (keeps the terminal's colour depth). An
    /// unknown name is a runtime fault that paints the error panel, so typos are loud.
    SetTheme(String),
    /// Switch to the next built-in theme, in [`Theme::names`](crate::Theme::names) order,
    /// wrapping.
    NextTheme,
    /// Switch to the previous built-in theme, wrapping.
    PrevTheme,
    /// Focus the widget with this id after the next view, so an id that view adds can be
    /// focused. An id not in the new focus ring is ignored.
    Focus(String),
    /// Move focus to the next id of the ring after the next view (like Tab).
    FocusNext,
    /// Move focus to the previous id of the ring after the next view (like Shift-Tab).
    FocusPrev,
    /// Run the closure off the UI thread and deliver its result to `update`. [`run`](crate::run)
    /// uses a worker thread; [`TestApp`](crate::TestApp) runs it inline, so tests stay
    /// deterministic.
    Task(Task<M>),
    /// Opens or closes the runtime's keymap help overlay ([`App::help`] sections first, then
    /// the built-in ones). While it is open, Esc or `?` closes it and other keys are ignored.
    ToggleHelp,
    /// Hand the terminal to `f` (an `$EDITOR`, a pager, a child shell): the runtime leaves raw
    /// mode, the alternate screen, mouse, paste, focus and keyboard-enhancement modes, runs `f`
    /// on the loop thread (input is paused), restores everything and redraws. The terminal is
    /// restored even when `f` panics. [`TestApp`](crate::TestApp) just runs `f` inline.
    Suspend(Suspend),
    /// Like [`Cmd::Suspend`], but the closure returns a message, which goes to `update` after
    /// the terminal is restored (build it with [`Cmd::suspend_map`]). [`TestApp`](crate::TestApp)
    /// runs it inline and queues the message like a task result.
    SuspendMap(Task<M>),
    /// Write these bytes to the terminal as they are (an OSC 52 clipboard copy, a title, a
    /// bell), after the frame this update produces is drawn, in command order.
    /// [`TestApp::take_emitted`](crate::TestApp::take_emitted) collects them.
    Emit(Vec<u8>),
    /// Turn mouse motion (hover) reports on or off while the mouse is captured
    /// ([`RunOptions::hover`](crate::RunOptions::hover) sets the start value). Off, the
    /// runtime also ignores `Moved` events, so hover state stays put.
    MouseMotion(bool),
}

/// The closure inside [`Cmd::Task`].
pub type Task<M> = Box<dyn FnOnce() -> M + Send>;

/// The closure inside [`Cmd::Suspend`].
pub type Suspend = Box<dyn FnOnce() + Send>;

/// A queued terminal hand-over: a [`Cmd::Suspend`] or a [`Cmd::SuspendMap`] closure
/// ([`Runtime::take_handovers`](crate::Runtime::take_handovers),
/// [`Driver::take_handovers`](crate::Driver::take_handovers)).
#[non_exhaustive]
pub enum Handover<M> {
    /// From [`Cmd::Suspend`].
    Run(Suspend),
    /// From [`Cmd::SuspendMap`].
    Map(Task<M>),
}

impl<M> Handover<M> {
    /// Runs the closure (call it with the terminal handed over); the message to feed back to
    /// `update`, if any.
    ///
    /// ```
    /// use cascivo_tui::app::Handover;
    ///
    /// assert_eq!(Handover::Map(Box::new(|| 3)).run(), Some(3));
    /// assert_eq!(Handover::<u8>::Run(Box::new(|| {})).run(), None);
    /// ```
    pub fn run(self) -> Option<M> {
        match self {
            Self::Run(f) => {
                f();
                None
            }
            Self::Map(f) => Some(f()),
        }
    }
}

impl<M> std::fmt::Debug for Handover<M> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::Run(_) => "Run(..)",
            Self::Map(_) => "Map(..)",
        })
    }
}

// Hand-written because a `Task` closure has no Debug or PartialEq (and `Cmd` is not Clone).
impl<M: std::fmt::Debug> std::fmt::Debug for Cmd<M> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::None => f.write_str("None"),
            Self::Quit => f.write_str("Quit"),
            Self::Msg(m) => f.debug_tuple("Msg").field(m).finish(),
            Self::Batch(v) => f.debug_tuple("Batch").field(v).finish(),
            Self::Tick(d, m) => f.debug_tuple("Tick").field(d).field(m).finish(),
            Self::SetTheme(n) => f.debug_tuple("SetTheme").field(n).finish(),
            Self::NextTheme => f.write_str("NextTheme"),
            Self::PrevTheme => f.write_str("PrevTheme"),
            Self::Focus(id) => f.debug_tuple("Focus").field(id).finish(),
            Self::FocusNext => f.write_str("FocusNext"),
            Self::FocusPrev => f.write_str("FocusPrev"),
            Self::Task(_) => f.write_str("Task(..)"),
            Self::ToggleHelp => f.write_str("ToggleHelp"),
            Self::Suspend(_) => f.write_str("Suspend(..)"),
            Self::SuspendMap(_) => f.write_str("SuspendMap(..)"),
            Self::Emit(b) => f.debug_tuple("Emit").field(b).finish(),
            Self::MouseMotion(on) => f.debug_tuple("MouseMotion").field(on).finish(),
        }
    }
}

/// Structural equality; a [`Cmd::Task`], [`Cmd::Suspend`] or [`Cmd::SuspendMap`] equals nothing, not even itself.
impl<M: PartialEq> PartialEq for Cmd<M> {
    fn eq(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::None, Self::None)
            | (Self::Quit, Self::Quit)
            | (Self::NextTheme, Self::NextTheme)
            | (Self::PrevTheme, Self::PrevTheme)
            | (Self::FocusNext, Self::FocusNext)
            | (Self::FocusPrev, Self::FocusPrev)
            | (Self::ToggleHelp, Self::ToggleHelp) => true,
            (Self::Msg(a), Self::Msg(b)) => a == b,
            (Self::Batch(a), Self::Batch(b)) => a == b,
            (Self::Tick(d, a), Self::Tick(e, b)) => d == e && a == b,
            (Self::SetTheme(a), Self::SetTheme(b)) | (Self::Focus(a), Self::Focus(b)) => a == b,
            (Self::Emit(a), Self::Emit(b)) => a == b,
            (Self::MouseMotion(a), Self::MouseMotion(b)) => a == b,
            _ => false,
        }
    }
}

impl<M> Cmd<M> {
    /// [`Cmd::Suspend`] from any closure.
    pub fn suspend(f: impl FnOnce() + Send + 'static) -> Self {
        Self::Suspend(Box::new(f))
    }

    /// [`Cmd::SuspendMap`]: runs `f` with the terminal handed over, then delivers `map(result)`
    /// to `update`.
    ///
    /// ```
    /// use cascivo_tui::Cmd;
    ///
    /// let c: Cmd<String> = Cmd::suspend_map(|| 0_i32, |code| format!("exit {code}"));
    /// assert!(matches!(c, Cmd::SuspendMap(_)));
    /// ```
    pub fn suspend_map<T: 'static>(
        f: impl FnOnce() -> T + Send + 'static,
        map: impl FnOnce(T) -> M + Send + 'static,
    ) -> Self
    where
        M: 'static,
    {
        Self::SuspendMap(Box::new(move || map(f())))
    }

    /// [`Cmd::Emit`] from anything byte-like.
    ///
    /// ```
    /// use cascivo_tui::Cmd;
    ///
    /// let c: Cmd<()> = Cmd::emit("\x07");
    /// assert_eq!(c, Cmd::Emit(vec![7]));
    /// ```
    pub fn emit(bytes: impl Into<Vec<u8>>) -> Self {
        Self::Emit(bytes.into())
    }

    /// [`Cmd::None`].
    pub fn none() -> Self {
        Self::None
    }

    /// [`Cmd::Tick`] with milliseconds.
    pub fn tick(ms: u64, msg: M) -> Self {
        Self::Tick(Duration::from_millis(ms), msg)
    }

    /// [`Cmd::Focus`] from anything string-like.
    pub fn focus(id: impl Into<String>) -> Self {
        Self::Focus(id.into())
    }

    /// [`Cmd::Task`] from a closure.
    ///
    /// ```
    /// use cascivo_tui::Cmd;
    ///
    /// let c: Cmd<u32> = Cmd::task(|| 6 * 7);
    /// assert!(matches!(c, Cmd::Task(_)));
    /// ```
    pub fn task(f: impl FnOnce() -> M + Send + 'static) -> Self {
        Self::Task(Box::new(f))
    }

    /// [`Cmd::Batch`] from any iterator.
    pub fn batch(cmds: impl IntoIterator<Item = Self>) -> Self {
        Self::Batch(cmds.into_iter().collect())
    }
}

/// An application: state, a pure `view`, and `update` for messages.
///
/// Focus is runtime state (widgets declare ids with [`Node::id`]). A key goes to the focused
/// widget, then [`keys`](Self::keys), then Tab/Shift-Tab focus movement; an open modal
/// ([`Widget::traps_focus`](crate::node::Widget::traps_focus)) confines focus and skips
/// `keys`. `ctrl+c` always quits, whatever the app binds.
///
/// ```no_run
/// use cascivo_tui::prelude::*;
///
/// #[derive(Clone)]
/// enum Msg { Inc, Quit }
///
/// struct Counter(i32);
///
/// impl App for Counter {
///     type Msg = Msg;
///     fn update(&mut self, msg: Msg) -> Cmd<Msg> {
///         match msg {
///             Msg::Inc => { self.0 += 1; Cmd::none() }
///             Msg::Quit => Cmd::Quit,
///         }
///     }
///     fn view(&self) -> Node<Msg> {
///         col("p-1", [text(format!("count: {}", self.0)).into()])
///     }
///     fn keys(&self) -> Keymap<Msg> {
///         Keymap::new().bind("+", "add", Msg::Inc).bind("q", "quit", Msg::Quit)
///     }
/// }
///
/// fn main() -> Result<(), TuiError> {
///     run(Counter(0))
/// }
/// ```
pub trait App {
    /// The message type; cloned out of keymaps and widgets.
    type Msg: Clone + 'static;

    /// Runs once before the first draw.
    fn init(&mut self) -> Cmd<Self::Msg> {
        Cmd::None
    }

    /// Told the active theme's name: once before [`init`](Self::init) (the theme from
    /// `RunOptions` or `CASCIVO_THEME`), then after every switch by [`Cmd::SetTheme`],
    /// [`Cmd::NextTheme`] or [`Cmd::PrevTheme`]. The returned command runs like `update`'s.
    fn theme_changed(&mut self, name: &str) -> Cmd<Self::Msg> {
        let _ = name;
        Cmd::None
    }

    /// Applies a message.
    fn update(&mut self, msg: Self::Msg) -> Cmd<Self::Msg>;

    /// Builds the tree for the current state. Called per draw and per key; keep it pure.
    fn view(&self) -> Node<Self::Msg>;

    /// App-wide bindings, consulted after the focused widget. Ignored while a modal is open.
    fn keys(&self) -> Keymap<Self::Msg> {
        Keymap::new()
    }

    /// Receives a [`Waker`] once, before [`init`](Self::init). Keep it (or hand clones to
    /// threads) to send messages into the loop from outside: a file watcher, a socket.
    fn connect(&mut self, waker: Waker<Self::Msg>) {
        let _ = waker;
    }

    /// A mouse event no node took (see [`events`](crate::events)); `hit` is the id of the
    /// topmost node under the pointer, if any.
    fn mouse(&self, ev: &Mouse, hit: Option<&str>) -> Option<Self::Msg> {
        let _ = (ev, hit);
        None
    }

    /// A bracketed paste that no text owner or focused widget took.
    fn paste(&self, text: &str) -> Option<Self::Msg> {
        let _ = text;
        None
    }

    /// The terminal window gained (`true`) or lost focus (needs
    /// [`RunOptions::focus_events`](crate::RunOptions::focus_events)).
    fn terminal_focus(&mut self, gained: bool) -> Cmd<Self::Msg> {
        let _ = gained;
        Cmd::None
    }

    /// App sections for the keymap help ([`Cmd::ToggleHelp`]), shown before the built-in
    /// ones; a section [`scope`](HelpSection::scope)d to a container that holds the focus
    /// comes first.
    fn help(&self) -> Vec<HelpSection> {
        Vec::new()
    }

    /// Sees every key press before widgets, text owners and [`keys`](Self::keys) (not while a
    /// modal or the help overlay is open; `ctrl+c` still quits first). `Some` consumes the
    /// key: an embedded terminal emulator or an app-owned text field takes keys here.
    /// `focused` is the focused id.
    fn intercept_key(&self, key: &KeyEvent, focused: Option<&str>) -> Option<Self::Msg> {
        let _ = (key, focused);
        None
    }

    /// Sees every mouse event, as the terminal sent it, before node handlers and bubbling
    /// (after hover, capture and click-to-focus are updated). `hit` is the id the event would
    /// go to (the captured node during a drag). `Some` consumes it.
    fn raw_mouse(&self, ev: &MouseEvent, hit: Option<&str>) -> Option<Self::Msg> {
        let _ = (ev, hit);
        None
    }

    /// Resolves a key press that [`intercept_key`](Self::intercept_key) left alone. The
    /// default is [`route`]; override it for an app's own chord engine, calling `route` for
    /// the cases it does not take. Returning [`Dispatch::Prefix`] keeps the chord pending, as
    /// a keymap sequence does.
    fn resolve_key(&self, key: &KeyEvent, r: &Route<'_, Self::Msg>) -> Dispatch<Self::Msg> {
        route(key, r)
    }
}
