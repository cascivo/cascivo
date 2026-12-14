//! Headless test helpers: drive an [`App`] with key chords and a virtual clock, then assert on
//! plain text or on single cells.
//!
//! **Text rule** (used by [`TestApp::render`] and [`render_to_string`]): the screen is
//! `rows` lines joined by `'\n'`; trailing spaces are trimmed from every line, and trailing
//! *empty* lines are dropped (so a blank screen is `""`). Leading and interior blank lines
//! stay, so row positions in the string match screen rows.
//!
//! # Event loop driver
//!
//! [`TestApp`] also runs the real loop's coalescing without a terminal. [`TestApp::waker`]
//! hands out the [`Waker`] the app got in [`App::connect`]; what it sends is *queued* until
//! [`TestApp::pump`] applies it (with finished tasks and due ticks) and draws once if
//! anything asked for a redraw. [`TestApp::send`] is waker + pump, [`TestApp::events`] queues
//! several terminal events for one pump, and [`TestApp::draws`] counts the draws so a test
//! can assert that a burst cost one. The key and mouse helpers each draw once; `render`,
//! `cell` and `assert_snapshot` only re-render for inspection and are not counted.
//!
//! Snapshots are plain `assert_eq!` against inline strings, or file snapshots through
//! [`TestApp::assert_snapshot`]; no snapshot crate is needed.

use std::sync::mpsc::Receiver;
use std::time::Duration;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{
    Event, KeyCode, KeyEvent, KeyModifiers, MouseButton, MouseEvent, MouseEventKind,
};
use ratatui::layout::Rect;
use ratatui::style::{Color, Modifier};

use crate::app::App;
use crate::class::Role;
use crate::error::TuiError;
use crate::keys::Chord;
use crate::node::Node;
use crate::runtime::{Incoming, MAX_CHAIN, Runtime, StepOut, Waker, channel, drain};
use crate::theme::Theme;

/// One screen cell with its style and, when it matches the theme, role names.
///
/// `Display` reads like `"x fg=accent bg=surface +BOLD"`; a colour that is no theme role
/// prints as its colour value (e.g. `#ff0000`, `reset`).
///
/// A colour shared by several roles resolves to the first of them in [`Role::ALL`] order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CellView {
    /// The cell's glyph (a space for an empty cell).
    pub symbol: String,
    /// Foreground colour.
    pub fg: Color,
    /// Background colour.
    pub bg: Color,
    /// Text modifiers.
    pub modifiers: Modifier,
    /// The role whose colour equals `fg`, if any.
    pub fg_role: Option<Role>,
    /// The role whose colour equals `bg`, if any.
    pub bg_role: Option<Role>,
}

impl std::fmt::Display for CellView {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let name = |role: Option<Role>, c: Color| match role {
            Some(r) => r.name().to_owned(),
            None => c.to_string(),
        };
        write!(
            f,
            "{} fg={} bg={}",
            self.symbol,
            name(self.fg_role, self.fg),
            name(self.bg_role, self.bg)
        )?;
        for (m, _) in self.modifiers.iter_names() {
            write!(f, " +{m}")?;
        }
        Ok(())
    }
}

fn role_of(theme: &Theme, c: Color) -> Option<Role> {
    Role::ALL.into_iter().find(|r| theme.color(*r) == c)
}

/// The text of `buf` under the module's trimming rule.
pub(crate) fn buffer_text(buf: &Buffer) -> String {
    buffer_lines(buf, false)
}

/// The rows of `buf`, each trimmed at the end; blank trailing rows dropped unless `keep_blank`.
fn buffer_lines(buf: &Buffer, keep_blank: bool) -> String {
    let mut lines: Vec<String> = (0..buf.area.height)
        .map(|y| {
            // A wide glyph's trailing cells hold blanks; skip them so the text is not
            // padded between characters.
            let mut s = String::new();
            let mut skip = 0;
            for x in 0..buf.area.width {
                if skip > 0 {
                    skip -= 1;
                    continue;
                }
                let sym = buf[(x, y)].symbol();
                skip = ratatui::text::Span::raw(sym).width().saturating_sub(1);
                s.push_str(sym);
            }
            s.trim_end().to_owned()
        })
        .collect();
    while !keep_blank && lines.last().is_some_and(String::is_empty) {
        lines.pop();
    }
    lines.join("\n")
}

/// Renders a node once, statelessly, with the default theme and no focus.
///
/// Text follows the module's trimming rule.
///
/// ```
/// use cascivo_tui::{col, render_to_string, text, Node};
///
/// let n: Node<()> = col("", [text("hi").into()]);
/// assert_eq!(render_to_string(&n, 10, 3).unwrap(), "hi");
/// let bad: Node<()> = col("bg-primry", []);
/// assert!(render_to_string(&bad, 10, 3).is_err());
/// ```
///
/// # Errors
/// [`TuiError::Class`] when any class string is invalid.
pub fn render_to_string<M>(node: &Node<M>, cols: u16, rows: u16) -> Result<String, TuiError> {
    let area = Rect::new(0, 0, cols, rows);
    let mut buf = Buffer::empty(area);
    crate::layout::render(node, area, &mut buf, &Theme::default(), None)?;
    Ok(buffer_text(&buf))
}

/// `-expected` / `+actual` per differing line, with unchanged lines as context.
fn line_diff(want: &str, got: &str) -> String {
    let (w, g): (Vec<&str>, Vec<&str>) = (want.lines().collect(), got.lines().collect());
    (0..w.len().max(g.len()))
        .flat_map(|i| match (w.get(i), g.get(i)) {
            (Some(a), Some(b)) if a == b => vec![format!("  {a}")],
            (a, b) => a
                .map(|a| format!("-{a}"))
                .into_iter()
                .chain(b.map(|b| format!("+{b}")))
                .collect(),
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// How [`TestApp`] delivers key presses: as a terminal with or without the kitty keyboard
/// protocol would send them ([`TestApp::keyboard`]).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KeyEncoding {
    /// Every chord arrives as written (the kitty protocol disambiguates them);
    /// [`Runtime::kitty`] reports `true`.
    Kitty,
    /// Chords a legacy terminal cannot tell apart arrive as what it sends: `ctrl+i` as Tab,
    /// `ctrl+m` as Enter, `ctrl+[` as Esc, `ctrl+space` and `ctrl+2` as `ctrl+space`,
    /// `ctrl+backspace` as `ctrl+h`, Shift dropped from `ctrl+<letter>` and from Enter,
    /// Backspace, Esc and Space; Ctrl dropped from Enter and Tab.
    Legacy,
}

impl KeyEncoding {
    /// The key event a terminal in this mode reports for `key`.
    ///
    /// ```
    /// use cascivo_tui::testing::KeyEncoding;
    /// use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
    ///
    /// let ctrl_i = KeyEvent::new(KeyCode::Char('i'), KeyModifiers::CONTROL);
    /// assert_eq!(KeyEncoding::Legacy.encode(ctrl_i).code, KeyCode::Tab);
    /// assert_eq!(KeyEncoding::Kitty.encode(ctrl_i), ctrl_i);
    /// ```
    pub fn encode(self, key: KeyEvent) -> KeyEvent {
        if self == Self::Kitty {
            return key;
        }
        let ctrl = key.modifiers.contains(KeyModifiers::CONTROL);
        let shift = KeyModifiers::SHIFT;
        let rest = key.modifiers - KeyModifiers::CONTROL - shift;
        let with = |code, mods| KeyEvent::new(code, mods);
        match key.code {
            KeyCode::Char('i' | 'I') if ctrl => with(KeyCode::Tab, rest),
            KeyCode::Char('m' | 'M') if ctrl => with(KeyCode::Enter, rest),
            KeyCode::Char('[') if ctrl => with(KeyCode::Esc, rest),
            KeyCode::Char(' ' | '2') if ctrl => {
                with(KeyCode::Char(' '), rest | KeyModifiers::CONTROL)
            }
            KeyCode::Backspace if ctrl => with(KeyCode::Char('h'), rest | KeyModifiers::CONTROL),
            KeyCode::Char(c) if ctrl && c.is_ascii_alphabetic() => with(
                KeyCode::Char(c.to_ascii_lowercase()),
                rest | KeyModifiers::CONTROL,
            ),
            KeyCode::Enter | KeyCode::Tab => {
                with(key.code, key.modifiers - KeyModifiers::CONTROL - shift)
            }
            KeyCode::Backspace | KeyCode::Esc | KeyCode::Char(' ') => {
                with(key.code, key.modifiers - shift)
            }
            _ => key,
        }
    }
}

/// Turns a drawn screen into snapshot text, for [`TestApp::snapshot`] and
/// [`TestApp::assert_snapshot_as`]. Closures `Fn(&Buffer, &Theme) -> String` implement it.
pub trait SnapshotFormat {
    /// The text for `buf`, drawn with `theme`.
    fn format(&self, buf: &Buffer, theme: &Theme) -> String;

    /// The snapshot file extension (`txt` by default).
    fn extension(&self) -> &str {
        "txt"
    }
}

impl<F: Fn(&Buffer, &Theme) -> String> SnapshotFormat for F {
    fn format(&self, buf: &Buffer, theme: &Theme) -> String {
        self(buf, theme)
    }
}

/// The screen text under the module's trimming rule (what [`TestApp::assert_snapshot`] uses).
#[derive(Debug, Clone, Copy, Default)]
pub struct PlainText;

impl SnapshotFormat for PlainText {
    fn format(&self, buf: &Buffer, _: &Theme) -> String {
        plain_text(buf)
    }
}

impl PlainText {
    /// The same text keeping blank trailing rows, one line per buffer row (for a snapshot
    /// corpus that records the full height).
    ///
    /// ```
    /// use cascivo_tui::testing::{PlainText, SnapshotFormat};
    /// use cascivo_tui::Theme;
    /// use ratatui::buffer::Buffer;
    /// use ratatui::layout::Rect;
    ///
    /// let mut b = Buffer::empty(Rect::new(0, 0, 6, 3));
    /// b.set_string(0, 0, "hi", ratatui::style::Style::new());
    /// let theme = Theme::default();
    /// assert_eq!(PlainText.format(&b, &theme), "hi");
    /// assert_eq!(PlainText::keep_blank_rows().format(&b, &theme), "hi\n\n");
    /// ```
    #[must_use]
    pub fn keep_blank_rows() -> PlainTextRows {
        PlainTextRows
    }
}

/// [`PlainText`] that keeps blank trailing rows (row ends are still trimmed); made by
/// [`PlainText::keep_blank_rows`].
#[derive(Debug, Clone, Copy, Default)]
pub struct PlainTextRows;

impl SnapshotFormat for PlainTextRows {
    fn format(&self, buf: &Buffer, _: &Theme) -> String {
        buffer_lines(buf, true)
    }
}

/// The [`PlainText`] snapshot of any buffer (one a host loop or a [`Driver`](crate::Driver)
/// drew): rows joined by `\n`, trailing blanks and blank trailing rows trimmed.
///
/// ```
/// use cascivo_tui::testing::plain_text;
/// use ratatui::buffer::Buffer;
/// use ratatui::layout::Rect;
///
/// let mut b = Buffer::empty(Rect::new(0, 0, 6, 3));
/// b.set_string(0, 0, "hi", ratatui::style::Style::new());
/// assert_eq!(plain_text(&b), "hi");
/// ```
pub fn plain_text(buf: &Buffer) -> String {
    buffer_text(buf)
}

/// The [`RoleLayers`] snapshot of any buffer: the text, then the style runs with colours
/// named by `theme`'s roles.
pub fn role_layers(buf: &Buffer, theme: &Theme) -> String {
    RoleLayers.format(buf, theme)
}

/// The screen text, then one block per row listing its style runs: `<row>: <from>..<to>
/// fg=<role> bg=<role> +MODIFIER`, with colours named by theme role (as [`CellView`] does).
/// Runs that are all blank with the default style are left out, so a role change shows up as
/// a one-line diff.
#[derive(Debug, Clone, Copy, Default)]
pub struct RoleLayers;

impl SnapshotFormat for RoleLayers {
    fn format(&self, buf: &Buffer, theme: &Theme) -> String {
        let mut out = buffer_text(buf);
        out.push_str("\n--- styles");
        let name = |c: Color| match role_of(theme, c) {
            Some(r) => r.name().to_owned(),
            None => c.to_string(),
        };
        let a = buf.area;
        for y in a.y..a.y + a.height {
            let mut x = a.x;
            while x < a.x + a.width {
                let c = &buf[(x, y)];
                let key = (c.fg, c.bg, c.modifier);
                let from = x;
                let mut blank = true;
                while x < a.x + a.width && {
                    let d = &buf[(x, y)];
                    (d.fg, d.bg, d.modifier) == key
                } {
                    blank &= buf[(x, y)].symbol() == " ";
                    x += 1;
                }
                let plain = key == (Color::Reset, Color::Reset, Modifier::empty());
                if blank && plain {
                    continue;
                }
                out.push_str(&format!(
                    "\n{y}: {from}..{x} fg={} bg={}",
                    name(key.0),
                    name(key.1)
                ));
                for (m, _) in key.2.iter_names() {
                    out.push_str(&format!(" +{m}"));
                }
            }
        }
        out
    }

    fn extension(&self) -> &str {
        "styles.txt"
    }
}

/// Compares `buf` formatted by `fmt` with `tests/snapshots/<name>.<fmt.extension()>`, like
/// [`TestApp::assert_snapshot_as`], for a buffer drawn outside a [`TestApp`] (a host loop, a
/// [`Driver`](crate::Driver)). A missing file is written; a non-empty `UPDATE_SNAPSHOTS` other than `0` rewrites it;
/// a non-empty `SNAPSHOTS_STRICT` other than `0` makes a missing file panic instead (set it on CI).
///
/// # Panics
/// When the text differs (with a line diff), the file is missing under `SNAPSHOTS_STRICT`, the
/// file cannot be read or written, or `name`
/// is empty, starts with `.` or contains a path separator.
pub fn assert_buffer_snapshot(name: &str, buf: &Buffer, theme: &Theme, fmt: &dyn SnapshotFormat) {
    check_name(name);
    compare_snapshot(name, &fmt.format(buf, theme), fmt.extension());
}

/// [`assert_buffer_snapshot`] against the file at `path`, for an app with its own snapshot
/// layout: the path is used as given (no extension is added; a relative path is relative to
/// the working directory, which `cargo test` sets to the crate root). A missing file is
/// written, its directories created; a non-empty `UPDATE_SNAPSHOTS` other than `0` rewrites it;
/// with `SNAPSHOTS_STRICT` set the same way a missing file panics, so CI catches a forgotten update.
///
/// ```no_run
/// use cascivo_tui::testing::{PlainText, assert_buffer_snapshot_at};
/// use cascivo_tui::Theme;
/// use ratatui::buffer::Buffer;
/// use ratatui::layout::Rect;
///
/// let buf = Buffer::empty(Rect::new(0, 0, 10, 4));
/// let fmt = PlainText::keep_blank_rows();
/// assert_buffer_snapshot_at("tests/golden/empty.screen", &buf, &Theme::default(), &fmt);
/// ```
///
/// # Panics
/// When the text differs (with a line diff), or the file cannot be read or written.
pub fn assert_buffer_snapshot_at(
    path: impl AsRef<std::path::Path>,
    buf: &Buffer,
    theme: &Theme,
    fmt: &dyn SnapshotFormat,
) {
    let path = path.as_ref();
    compare_at(&path.display().to_string(), path, &fmt.format(buf, theme));
}

fn check_name(name: &str) {
    assert!(
        !name.is_empty() && !name.contains(['/', '\\']) && !name.starts_with('.'),
        "TestApp::assert_snapshot: invalid name \"{name}\""
    );
}

fn compare_snapshot(name: &str, screen: &str, extension: &str) {
    let dir = std::path::PathBuf::from(
        std::env::var_os("CARGO_MANIFEST_DIR").unwrap_or_else(|| ".".into()),
    )
    .join("tests")
    .join("snapshots");
    compare_at(name, &dir.join(format!("{name}.{extension}")), screen);
}

/// Whether an env value switches a snapshot mode on: any non-empty value except `0`.
fn flag_on(v: Option<&str>) -> bool {
    v.is_some_and(|v| !v.is_empty() && v != "0")
}

fn env_flag(name: &str) -> bool {
    flag_on(std::env::var(name).ok().as_deref())
}

fn compare_at(name: &str, path: &std::path::Path, screen: &str) {
    compare_with(
        name,
        path,
        screen,
        env_flag("UPDATE_SNAPSHOTS"),
        env_flag("SNAPSHOTS_STRICT"),
    );
}

fn compare_with(name: &str, path: &std::path::Path, screen: &str, update: bool, strict: bool) {
    if !update && strict && !path.exists() {
        panic!(
            "snapshot \"{name}\" is missing ({}); run once with UPDATE_SNAPSHOTS=1 to create it",
            path.display()
        );
    }
    if update || !path.exists() {
        path.parent()
            .filter(|d| !d.as_os_str().is_empty())
            .map_or(Ok(()), std::fs::create_dir_all)
            .and_then(|()| std::fs::write(path, screen))
            .unwrap_or_else(|e| panic!("cannot write snapshot {}: {e}", path.display()));
        return;
    }
    let want = std::fs::read_to_string(path)
        .unwrap_or_else(|e| panic!("cannot read snapshot {}: {e}", path.display()));
    // Files get a trailing newline from editors. A screen text that ends in blank rows
    // (`PlainText::keep_blank_rows`) matches as written, or minus that one added newline,
    // so its rows still count.
    let want = if screen.ends_with('\n') {
        if want == screen {
            &want
        } else {
            want.strip_suffix('\n').unwrap_or(&want)
        }
    } else {
        want.trim_end_matches('\n')
    };
    assert!(
        want == screen,
        "snapshot \"{name}\" differs ({}); rerun with UPDATE_SNAPSHOTS=1 to accept\n{}",
        path.display(),
        line_diff(want, screen)
    );
}

/// A headless harness: an [`App`] in a [`Runtime`] on a fixed grid with a virtual clock.
///
/// Every action redraws. Time only moves with [`advance`](Self::advance), so
/// [`Cmd::tick`](crate::Cmd::tick) tests are deterministic.
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// #[derive(Clone)]
/// enum Msg { Inc, Quit }
/// struct Counter(i32);
/// impl App for Counter {
///     type Msg = Msg;
///     fn update(&mut self, m: Msg) -> Cmd<Msg> {
///         match m {
///             Msg::Inc => { self.0 += 1; Cmd::none() }
///             Msg::Quit => Cmd::Quit,
///         }
///     }
///     fn view(&self) -> Node<Msg> {
///         col("", [text(format!("count: {}", self.0)).into()])
///     }
///     fn keys(&self) -> Keymap<Msg> {
///         Keymap::new().bind("+", "add", Msg::Inc).bind("q", "quit", Msg::Quit)
///     }
/// }
///
/// let mut t = TestApp::new(Counter(0), 20, 3);
/// t.press("+").press("+");
/// assert_eq!(t.render().unwrap(), "count: 2");
/// assert!(!t.is_quit());
/// t.press("q");
/// assert!(t.is_quit());
/// ```
pub struct TestApp<A: App> {
    rt: Runtime<A>,
    buf: Buffer,
    now: Duration,
    waker: Waker<A::Msg>,
    rx: Receiver<Incoming<A::Msg>>,
    draws: usize,
    keyboard: Option<KeyEncoding>,
}

impl<A: App> TestApp<A> {
    /// Starts `app` on a `cols` x `rows` grid with the default theme (true colour).
    pub fn new(app: A, cols: u16, rows: u16) -> Self {
        let mut rt = Runtime::new(app, Theme::default(), cols, rows);
        // Before `start`, as in the real loop, so `init` may already use the waker.
        let (waker, rx) = channel();
        rt.app_mut().connect(waker.clone());
        rt.start(Duration::ZERO);
        let mut t = Self {
            rt,
            buf: Buffer::empty(Rect::new(0, 0, cols, rows)),
            now: Duration::ZERO,
            waker,
            rx,
            draws: 0,
            keyboard: None,
        };
        t.redraw();
        t
    }

    /// Switches theme.
    ///
    /// # Panics
    /// On an unknown theme name (test-only API); the message lists the valid names.
    #[must_use]
    pub fn theme(mut self, name: &str) -> Self {
        if Theme::by_name(name).is_none() {
            panic!(
                "TestApp::theme: unknown theme \"{name}\"; available: {}",
                Theme::names().join(", ")
            );
        }
        // Through the command so the app's `theme_changed` hook fires as it does at runtime.
        self.rt
            .apply(crate::Cmd::SetTheme(name.to_owned()), self.now);
        self.inspect();
        self
    }

    /// Runs queued [`Cmd::Task`](crate::Cmd::Task) closures inline, feeding each result to
    /// `update`, until none are left (at most [`MAX_CHAIN`] rounds, so a task that always
    /// schedules another cannot hang a test).
    fn run_tasks(&mut self) {
        for _ in 0..MAX_CHAIN {
            let tasks = self.rt.take_tasks();
            if tasks.is_empty() || self.rt.quit_requested() {
                return;
            }
            for task in tasks {
                self.rt.apply(crate::Cmd::Msg(task()), self.now);
            }
        }
    }

    /// A loop draw: counted by [`draws`](Self::draws).
    fn redraw(&mut self) {
        self.inspect();
        self.draws += 1;
    }

    /// Draws for inspection (`render`, `cell`), which the loop would not have done.
    fn inspect(&mut self) {
        self.run_tasks();
        let (w, h) = self.rt.size();
        let area = Rect::new(0, 0, w, h);
        let mut buf = Buffer::empty(area);
        // Infallible: errors are painted as a panel and kept in `view_error`.
        let _ = self.rt.draw(area, &mut buf);
        self.buf = buf;
    }

    /// Presses a key chord such as `"ctrl+k"` or `"tab"`, then redraws.
    ///
    /// # Panics
    /// If `chord` does not parse; the message names it.
    pub fn press(&mut self, chord: &str) -> &mut Self {
        let c = Chord::parse(chord)
            .unwrap_or_else(|e| panic!("TestApp::press: invalid chord \"{chord}\": {e}"));
        self.rt
            .step(Event::Key(self.encode(c.to_key_event())), self.now);
        self.redraw();
        self
    }

    /// Delivers keys as a terminal in `enc` mode would ([`KeyEncoding`]) and sets
    /// [`Runtime::kitty`] to match. Without it keys arrive as written and `kitty()` is `false`.
    #[must_use]
    pub fn keyboard(mut self, enc: KeyEncoding) -> Self {
        self.keyboard = Some(enc);
        self.rt.set_kitty(enc == KeyEncoding::Kitty);
        self
    }

    fn encode(&self, k: KeyEvent) -> KeyEvent {
        self.keyboard.map_or(k, |e| e.encode(k))
    }

    /// Feeds one raw key event (any kind: press, repeat, release), unencoded, then redraws.
    pub fn key_event(&mut self, key: KeyEvent) -> &mut Self {
        self.rt.step(Event::Key(key), self.now);
        self.redraw();
        self
    }

    /// Takes the [`Cmd::Emit`](crate::Cmd::Emit) bytes queued since the last call, in order
    /// (the real loop writes them to the terminal after the frame).
    pub fn take_emitted(&mut self) -> Vec<Vec<u8>> {
        self.rt.take_emitted()
    }

    /// Types `s` one character at a time (uppercase letters carry shift, as [`Chord`] does).
    pub fn type_text(&mut self, s: &str) -> &mut Self {
        for ch in s.chars() {
            let k = Chord::from_event(&KeyEvent::new(KeyCode::Char(ch), KeyModifiers::NONE));
            self.rt
                .step(Event::Key(self.encode(k.to_key_event())), self.now);
            self.redraw();
        }
        self
    }

    /// Sends one mouse event at screen cell `(x, y)`, then redraws. The hit map is the one of
    /// the last draw, as in the real loop.
    pub fn mouse(&mut self, kind: MouseEventKind, x: u16, y: u16) -> &mut Self {
        let ev = MouseEvent {
            kind,
            column: x,
            row: y,
            modifiers: KeyModifiers::NONE,
        };
        self.rt.step(Event::Mouse(ev), self.now);
        self.redraw();
        self
    }

    /// Left press and release at `(x, y)`.
    pub fn click(&mut self, x: u16, y: u16) -> &mut Self {
        self.mouse(MouseEventKind::Down(MouseButton::Left), x, y)
            .mouse(MouseEventKind::Up(MouseButton::Left), x, y)
    }

    /// Right press and release at `(x, y)`.
    pub fn right_click(&mut self, x: u16, y: u16) -> &mut Self {
        self.mouse(MouseEventKind::Down(MouseButton::Right), x, y)
            .mouse(MouseEventKind::Up(MouseButton::Right), x, y)
    }

    /// Wheel at `(x, y)`: positive `lines` scroll down, negative up, one event per line.
    pub fn wheel(&mut self, x: u16, y: u16, lines: i32) -> &mut Self {
        let kind = if lines < 0 {
            MouseEventKind::ScrollUp
        } else {
            MouseEventKind::ScrollDown
        };
        for _ in 0..lines.unsigned_abs() {
            self.mouse(kind, x, y);
        }
        self
    }

    /// Left press at `from`, one drag event per cell to `to` along a straight line, release
    /// at `to`.
    pub fn drag(&mut self, from: (u16, u16), to: (u16, u16)) -> &mut Self {
        let left = MouseButton::Left;
        self.mouse(MouseEventKind::Down(left), from.0, from.1);
        let steps = from.0.abs_diff(to.0).max(from.1.abs_diff(to.1));
        for i in 1..=steps {
            let lerp = |a: u16, b: u16| {
                let (a, b, i, n) = (i32::from(a), i32::from(b), i32::from(i), i32::from(steps));
                u16::try_from(a + (b - a) * i / n).unwrap_or(0)
            };
            self.mouse(
                MouseEventKind::Drag(left),
                lerp(from.0, to.0),
                lerp(from.1, to.1),
            );
        }
        self.mouse(MouseEventKind::Up(left), to.0, to.1)
    }

    /// Moves the pointer to `(x, y)` with no button held.
    pub fn hover(&mut self, x: u16, y: u16) -> &mut Self {
        self.mouse(MouseEventKind::Moved, x, y)
    }

    /// A bracketed paste of `text`, then redraws.
    pub fn paste(&mut self, text: &str) -> &mut Self {
        self.rt.step(Event::Paste(text.to_owned()), self.now);
        self.redraw();
        self
    }

    /// The terminal window gains (`true`) or loses focus, then redraws.
    pub fn terminal_focus(&mut self, gained: bool) -> &mut Self {
        let ev = if gained {
            Event::FocusGained
        } else {
            Event::FocusLost
        };
        self.rt.step(ev, self.now);
        self.redraw();
        self
    }

    /// The runtime, for state the helpers do not expose (hit map, pending keys, help).
    pub fn runtime(&self) -> &Runtime<A> {
        &self.rt
    }

    /// Where the last draw put the hardware cursor, if anywhere.
    pub fn cursor(&self) -> Option<(u16, u16)> {
        self.rt.cursor()
    }

    /// Moves the virtual clock forward `ms` milliseconds, delivers due ticks, redraws.
    pub fn advance(&mut self, ms: u64) -> &mut Self {
        self.now += Duration::from_millis(ms);
        self.rt.poll_ticks(self.now);
        self.redraw();
        self
    }

    /// Resizes the grid and redraws.
    pub fn resize(&mut self, cols: u16, rows: u16) -> &mut Self {
        self.rt.step(Event::Resize(cols, rows), self.now);
        self.redraw();
        self
    }

    /// Draws afresh and returns the screen text (trailing spaces trimmed per row, trailing
    /// empty rows dropped; see the module docs).
    ///
    /// # Errors
    /// The view's class error or the keymap's bad chord, instead of the runtime's red panel.
    pub fn render(&mut self) -> Result<String, TuiError> {
        self.inspect();
        match self.rt.view_error() {
            Some(TuiError::Class(c)) => Err(TuiError::Class(c.clone())),
            Some(TuiError::Key(k)) => Err(TuiError::Key(k.clone())),
            _ => Ok(buffer_text(&self.buf)),
        }
    }

    /// Compares the screen text with `tests/snapshots/<name>.txt` under the running crate's
    /// manifest directory. The file is written when it is missing or when `UPDATE_SNAPSHOTS=1`
    /// is set; otherwise a mismatch panics with a line diff (`-` expected, `+` actual).
    ///
    /// # Panics
    /// On a mismatch, an unreadable or unwritable snapshot, an invalid `name` (it must be a
    /// plain file stem), or a view error (like [`render`](Self::render)).
    pub fn assert_snapshot(&mut self, name: &str) -> &mut Self {
        self.assert_snapshot_as(name, &PlainText)
    }

    /// Draws afresh and formats the screen with `fmt` (e.g. [`RoleLayers`]).
    ///
    /// # Errors
    /// The view's class error or the keymap's bad chord, as [`render`](Self::render).
    pub fn snapshot(&mut self, fmt: &dyn SnapshotFormat) -> Result<String, TuiError> {
        self.render()?;
        Ok(fmt.format(&self.buf, self.rt.theme()))
    }

    /// [`assert_snapshot`](Self::assert_snapshot) with a [`SnapshotFormat`]; the file is
    /// `tests/snapshots/<name>.<fmt.extension()>`.
    ///
    /// # Panics
    /// As [`assert_snapshot`](Self::assert_snapshot).
    pub fn assert_snapshot_as(&mut self, name: &str, fmt: &dyn SnapshotFormat) -> &mut Self {
        check_name(name);
        let screen = self
            .snapshot(fmt)
            .unwrap_or_else(|e| panic!("TestApp::assert_snapshot(\"{name}\"): {e}"));
        compare_snapshot(name, &screen, fmt.extension());
        self
    }

    /// The cell at column `x`, row `y` of a fresh draw.
    ///
    /// # Panics
    /// If `(x, y)` is outside the grid.
    pub fn cell(&mut self, x: u16, y: u16) -> CellView {
        self.inspect();
        let a = self.buf.area;
        assert!(
            x < a.width && y < a.height,
            "TestApp::cell({x}, {y}) is outside the {}x{} grid",
            a.width,
            a.height
        );
        let c = &self.buf[(x, y)];
        let theme = self.rt.theme();
        CellView {
            symbol: c.symbol().to_owned(),
            fg: c.fg,
            bg: c.bg,
            modifiers: c.modifier,
            fg_role: role_of(theme, c.fg),
            bg_role: role_of(theme, c.bg),
        }
    }

    /// A clone of the [`Waker`] the app received in [`App::connect`]. Messages it sends are
    /// queued until [`pump`](Self::pump), so tests choose when they land.
    pub fn waker(&self) -> Waker<A::Msg> {
        self.waker.clone()
    }

    /// Applies everything queued (waker messages, queued events, finished tasks, due ticks)
    /// through the real loop's coalescing, then draws once if anything asked for a redraw
    /// (not after a quit, where the real loop exits).
    ///
    /// # Panics
    /// If a queued input failure surfaces (cannot happen with this driver).
    pub fn pump(&mut self) -> &mut Self {
        let mut out = StepOut::default();
        let now = self.now;
        // Bounded like `run_tasks`: a task that always schedules another cannot hang a test.
        for _ in 0..MAX_CHAIN {
            for h in self.rt.take_handovers() {
                if let Some(m) = h.run() {
                    self.waker.send(m);
                }
            }
            // Tasks run inline and report back through the queue, as worker threads would.
            for task in self.rt.take_tasks() {
                self.waker.send(task());
            }
            let (s, idle) = match self.rx.try_recv() {
                Ok(first) => (
                    drain(&mut self.rt, first, &self.rx, || now)
                        .unwrap_or_else(|e| panic!("TestApp::pump: {e}")),
                    false,
                ),
                Err(_) => (self.rt.poll_ticks(now), true),
            };
            out.redraw |= s.redraw;
            out.quit |= s.quit;
            if out.quit || (idle && !self.rt.has_tasks()) {
                break;
            }
        }
        if out.redraw && !out.quit {
            self.redraw();
        }
        self
    }

    /// Sends `msg` through the waker and pumps: one draw.
    pub fn send(&mut self, msg: A::Msg) -> &mut Self {
        self.waker.send(msg);
        self.pump()
    }

    /// Queues terminal events and pumps once, so a burst costs one draw (unlike the per-event
    /// helpers such as [`press`](Self::press)).
    pub fn events(&mut self, evs: impl IntoIterator<Item = Event>) -> &mut Self {
        for e in evs {
            self.waker.send_event(e);
        }
        self.pump()
    }

    /// How many loop draws happened, the first one at start included. Every helper that moves
    /// the app draws once; [`pump`](Self::pump) draws once per call, and only when something
    /// asked for it. [`render`](Self::render), [`cell`](Self::cell) and
    /// [`assert_snapshot`](Self::assert_snapshot) do not count.
    pub fn draws(&self) -> usize {
        self.draws
    }

    /// The app, for asserting on state.
    pub fn app(&self) -> &A {
        self.rt.app()
    }

    /// The focused widget id.
    pub fn focused(&self) -> Option<&str> {
        self.rt.focused()
    }

    /// Whether the app quit (via `Cmd::Quit` or `ctrl+c`).
    pub fn is_quit(&self) -> bool {
        self.rt.quit_requested()
    }
}

#[cfg(test)]
mod snapshot_tests {
    use super::*;

    fn tmp(tag: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(format!(
            "cascivo-tui-373-{tag}-{}.screen",
            std::process::id()
        ))
    }

    #[test]
    fn flag_values() {
        assert!(!flag_on(None));
        assert!(!flag_on(Some("")));
        assert!(!flag_on(Some("0")));
        for v in ["1", "true", "yes", "TRUE"] {
            assert!(flag_on(Some(v)), "{v}");
        }
    }

    #[test]
    fn strict_panics_on_missing_file_but_update_creates_it() {
        let p = tmp("strict");
        let _ = std::fs::remove_file(&p);
        let r = std::panic::catch_unwind(|| compare_with("n", &tmp("strict"), "a", false, true));
        assert!(r.is_err());
        assert!(!p.exists());
        compare_with("n", &p, "a", true, true); // update wins over strict
        compare_with("n", &p, "a", false, true); // present: compares
        compare_with("n", &p, "a", false, false);
        let _ = std::fs::remove_file(&p);
    }

    #[test]
    fn lax_missing_file_is_written() {
        let p = tmp("lax");
        let _ = std::fs::remove_file(&p);
        compare_with("n", &p, "a", false, false);
        assert_eq!(std::fs::read_to_string(&p).unwrap(), "a");
        let _ = std::fs::remove_file(&p);
    }
}
