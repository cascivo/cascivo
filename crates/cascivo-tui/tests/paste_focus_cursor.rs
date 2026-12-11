//! Paste routing, terminal focus events and the hardware cursor (issue #352).
use cascivo_tui::prelude::*;
use ratatui::buffer::Buffer;
use ratatui::layout::Rect;

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    /// A widget's own `on_paste`.
    Pasted(String),
    /// A char fed one by one to a text owner.
    Typed(char),
    /// `App::paste`.
    AppPaste(String),
    /// The app keymap binding on `x`.
    AppX,
    Break,
}

/// Focusable, takes whole pastes.
struct Pasteable;

impl Widget<Msg> for Pasteable {
    fn render(&self, _: Rect, _: &mut Buffer, _: &RenderCx<'_>) {}
    fn focusable(&self) -> bool {
        true
    }
    fn on_paste(&self, text: &str) -> Option<Msg> {
        Some(Msg::Pasted(text.to_owned()))
    }
}

/// Focusable, no paste handling; shows a caret while focused.
struct Caret;

impl Widget<Msg> for Caret {
    fn render(&self, a: Rect, _: &mut Buffer, cx: &RenderCx<'_>) {
        if cx.state.focused {
            cx.set_cursor(a.x + 2, a.y);
        }
    }
    fn focusable(&self) -> bool {
        true
    }
}

#[derive(Clone, Copy)]
enum View {
    Pasteable,
    OwnerOnly,
    Plain,
    Carets,
    /// A paste-only widget first, then a caret widget.
    Mixed,
}

struct Demo {
    view: View,
    log: Vec<Msg>,
    focus_log: Vec<bool>,
    broken: bool,
}

impl App for Demo {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        if m == Msg::Break {
            self.broken = true;
        }
        self.log.push(m);
        Cmd::None
    }
    fn view(&self) -> Node<Msg> {
        if self.broken {
            return col("bg-primry", []);
        }
        match self.view {
            View::Pasteable => col("", [Node::leaf("h-1", Pasteable).id("p")]),
            View::OwnerOnly => col(
                "",
                [
                    Node::from(text("field"))
                        .id("field")
                        .owns_text(|k| match k.code {
                            ratatui::crossterm::event::KeyCode::Char(c) => Some(Msg::Typed(c)),
                            _ => None,
                        }),
                    Node::leaf("h-1", Pasteable).id("p"),
                ],
            ),
            View::Plain => col("", [Node::leaf("h-1", Caret).id("c")]),
            View::Mixed => col(
                "",
                [
                    Node::leaf("h-1", Pasteable).id("p"),
                    Node::leaf("h-1", Caret).id("c"),
                ],
            ),
            View::Carets => col(
                "",
                [
                    Node::leaf("h-1", Caret).id("a"),
                    Node::leaf("h-1", Caret).id("b"),
                ],
            ),
        }
    }
    fn keys(&self) -> Keymap<Msg> {
        Keymap::new()
            .bind("x", "x", Msg::AppX)
            .bind("b", "break", Msg::Break)
    }
    fn paste(&self, text: &str) -> Option<Msg> {
        Some(Msg::AppPaste(text.to_owned()))
    }
    fn terminal_focus(&mut self, gained: bool) -> Cmd<Msg> {
        self.focus_log.push(gained);
        Cmd::None
    }
}

fn app(view: View) -> TestApp<Demo> {
    TestApp::new(
        Demo {
            view,
            log: vec![],
            focus_log: vec![],
            broken: false,
        },
        20,
        4,
    )
}

#[test]
fn paste_goes_to_the_focused_widgets_on_paste_whole() {
    let mut t = app(View::Pasteable);
    t.paste("hello\nworld");
    assert_eq!(t.app().log, [Msg::Pasted("hello\nworld".into())]);
}

#[test]
fn paste_with_an_owner_and_no_on_paste_types_chars_into_the_owner() {
    let mut t = app(View::OwnerOnly);
    // Focus is on `p` (Pasteable) but the explicit owner takes precedence; it has no
    // `on_paste`, so the text is typed char by char. `x` is bound in the app keymap and
    // control chars (tab, newline, bell) are dropped.
    t.paste("a\tx\nb\u{7}c");
    assert_eq!(
        t.app().log,
        [
            Msg::Typed('a'),
            Msg::Typed('x'),
            Msg::Typed('b'),
            Msg::Typed('c')
        ]
    );
    assert!(
        !t.app().log.contains(&Msg::AppX),
        "paste must not trigger bindings"
    );
    assert!(
        !t.app().log.iter().any(|m| matches!(m, Msg::AppPaste(_))),
        "an owner swallows the paste"
    );
}

#[test]
fn paste_with_no_owner_and_no_on_paste_reaches_the_app() {
    let mut t = app(View::Plain);
    t.paste("clip");
    assert_eq!(t.app().log, [Msg::AppPaste("clip".into())]);
}

#[test]
fn an_empty_paste_still_reaches_the_app() {
    let mut t = app(View::Plain);
    t.paste("");
    assert_eq!(t.app().log, [Msg::AppPaste(String::new())]);
}

#[test]
fn terminal_focus_events_reach_the_app_and_the_runtime() {
    let mut t = app(View::Plain);
    assert!(t.runtime().terminal_focused());
    t.terminal_focus(false);
    assert!(!t.runtime().terminal_focused());
    t.terminal_focus(true);
    assert!(t.runtime().terminal_focused());
    assert_eq!(t.app().focus_log, [false, true]);
}

#[test]
fn hardware_cursor_follows_focus() {
    let mut t = app(View::Carets);
    // `a` is focused after the first draw; the caret sits two cells into its row.
    assert_eq!(t.focused(), Some("a"));
    assert_eq!(t.cursor(), Some((2, 0)));
    t.press("tab");
    assert_eq!(t.focused(), Some("b"));
    assert_eq!(t.cursor(), Some((2, 1)));
}

#[test]
fn hardware_cursor_is_none_when_the_focused_widget_has_no_caret() {
    let mut t = app(View::Mixed);
    assert_eq!(t.focused(), Some("p"));
    assert_eq!(t.cursor(), None);
    t.press("tab");
    assert_eq!(t.cursor(), Some((2, 1)));
    t.press("shift+tab");
    assert_eq!(t.cursor(), None, "the caret leaves with the focus");
}

#[test]
fn error_panel_clears_cursor_and_hits() {
    let mut t = app(View::Plain);
    assert_eq!(t.cursor(), Some((2, 0)));
    assert!(!t.runtime().hits().is_empty());
    t.press("b"); // the view now has an invalid class
    assert_eq!(t.cursor(), None);
    assert!(t.runtime().hits().is_empty());
    // And a click on the (now stale) position does nothing.
    t.click(1, 0);
    assert_eq!(t.app().log, [Msg::Break]);
}
