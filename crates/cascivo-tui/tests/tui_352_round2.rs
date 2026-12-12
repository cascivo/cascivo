//! #352 round 2: context menu hook, narrow list rows, cursor-following scroll, byte budgets.
use cascivo_tui::app::{App, Cmd};
use cascivo_tui::prelude::*;
use cascivo_tui::widgets::{Row, TextCursor, byte_counter, list_rows, scroll_view_following};
use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};

fn k(c: KeyCode) -> KeyEvent {
    KeyEvent::new(c, KeyModifiers::NONE)
}

// ---- 2. narrow rows keep status and tail ----
#[test]
fn narrow_rows_truncate_label_not_status_or_tail() {
    let rows = || {
        vec![
            Row::new("a-very-long-package-name")
                .secondary("crates/x")
                .status("✓11")
                .tail("(3)"),
        ]
    };
    for w in [10u16, 12, 14, 20] {
        let n: Node<usize> = list_rows(rows(), 0, |i| i).id("l");
        let s = render_to_string(&n, w, 1).unwrap();
        assert!(s.contains("✓11"), "status clipped at {w}: {s:?}");
        assert!(s.ends_with("(3)"), "tail clipped at {w}: {s:?}");
        // At 10 columns status + tail already fill the row; the label gets nothing.
        assert!(
            w == 10 || s.contains('…'),
            "label not truncated at {w}: {s:?}"
        );
    }
}

// ---- 3. scroll follows the cursor ----
#[test]
fn scroll_view_follows_line_both_ways() {
    let body = || -> Node<usize> {
        col(
            "",
            (0..10)
                .map(|i| text(format!("line {i}")).into())
                .collect::<Vec<_>>(),
        )
    };
    let down = scroll_view_following(body(), 10, 0, 6, |o| o).id("v");
    assert_eq!(
        render_to_string(&down, 8, 3).unwrap(),
        "line 4\nline 5\nline 6"
    );
    let up = scroll_view_following(body(), 10, 5, 1, |o| o).id("v");
    assert_eq!(render_to_string(&up, 8, 2).unwrap(), "line 1\nline 2");
    // Keys start from the adjusted window.
    let n = scroll_view_following(body(), 10, 0, 6, |o| o).id("v");
    render_to_string(&n, 8, 3).unwrap();
    assert_eq!(n.on_key(&k(KeyCode::Down)), Some(5));
}

#[test]
fn textarea_keeps_cursor_in_view_after_moves() {
    let c = TextCursor::default();
    let v = (0..20)
        .map(|i| format!("l{i}"))
        .collect::<Vec<_>>()
        .join("\n");
    let build = || -> Node<String> { textarea(&v, "", |s| s).cursor(&c).class("h-3").id("t") };
    c.set(0);
    let top = render_to_string(&build(), 6, 3).unwrap();
    assert_eq!(top, "l0\nl1\nl2");
    c.set(v.chars().count());
    assert!(render_to_string(&build(), 6, 3).unwrap().contains("l19"));
    c.set(0);
    assert_eq!(render_to_string(&build(), 6, 3).unwrap(), "l0\nl1\nl2");
}

// ---- 4. byte budgets ----
#[test]
fn textarea_budget_rejects_and_clips_paste() {
    let n: Node<String> = textarea("ab", "", |s| s).max_bytes(4).id("t");
    assert_eq!(n.on_key(&k(KeyCode::Char('c'))), Some("abc".into()));
    let full: Node<String> = textarea("abcd", "", |s| s).max_bytes(4).id("t");
    assert_eq!(full.on_key(&k(KeyCode::Char('x'))), Some("abcd".into()));
    assert_eq!(full.on_key(&k(KeyCode::Enter)), Some("abcd".into()));
    assert_eq!(full.on_key(&k(KeyCode::Backspace)), Some("abc".into()));
    // Multi-byte chars count by bytes; a paste clips on a char boundary.
    let m: Node<String> = textarea("a", "", |s| s).max_bytes(4).id("t");
    assert_eq!(m.on_paste("日本"), Some("a日".into()));
    let none: Node<String> = textarea("abcd", "", |s| s).max_bytes(4).id("t");
    assert_eq!(none.on_paste("zz"), Some("abcd".into()));
}

#[test]
fn input_budget_and_counter() {
    let n: Node<String> = input("ab", "", |s| s).max_bytes(3).id("i");
    assert_eq!(n.on_key(&k(KeyCode::Char('c'))), Some("abc".into()));
    let full: Node<String> = input("abc", "", |s| s).max_bytes(3).id("i");
    assert_eq!(full.on_key(&k(KeyCode::Char('d'))), Some("abc".into()));
    assert_eq!(full.on_paste("xyz"), Some("abc".into()));
    let p: Node<String> = input("a", "", |s| s).max_bytes(3).id("i");
    assert_eq!(p.on_paste("xyz"), Some("axy".into()));
    let c: Node = byte_counter("héllo", Some(10));
    assert_eq!(render_to_string(&c, 8, 1).unwrap(), "6/10");
    let c: Node = byte_counter("abc", None);
    assert_eq!(render_to_string(&c, 8, 1).unwrap(), "3");
}

// ---- 1. context menu ----
#[derive(Debug, Clone, PartialEq)]
enum Msg {
    Sel(usize),
    Menu(usize, u16, u16),
    MenuSel(usize),
    Close,
    Run(&'static str),
}

#[derive(Default)]
struct Demo {
    sel: usize,
    menu: Option<(usize, u16, u16)>,
    msel: usize,
    ran: Vec<&'static str>,
}

impl App for Demo {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        match m {
            Msg::Sel(i) => self.sel = i,
            Msg::Menu(i, x, y) => {
                self.menu = Some((i, x, y));
                self.msel = 0;
            }
            Msg::MenuSel(i) => self.msel = i,
            Msg::Close => self.menu = None,
            Msg::Run(n) => {
                self.ran.push(n);
                self.menu = None;
            }
        }
        Cmd::none()
    }
    fn view(&self) -> Node<Msg> {
        let rows = vec![Row::new("file.txt"), Row::new("src")];
        let l = list_rows(rows, self.sel, Msg::Sel)
            .on_context(Msg::Menu)
            .id("l");
        let mut kids: Vec<Node<Msg>> = vec![l];
        if let Some((i, x, y)) = self.menu {
            // Entries depend on the row's kind.
            let items = if i == 0 {
                vec![Command::new("Open", Msg::Run("open"))]
            } else {
                vec![
                    Command::new("Expand", Msg::Run("expand")),
                    Command::new("Delete", Msg::Run("delete")).hint("d"),
                ]
            };
            kids.push(context_menu(
                items,
                (x, y),
                self.msel,
                Msg::MenuSel,
                Msg::Close,
            ));
        }
        col("", kids)
    }
}

#[test]
fn right_click_opens_kind_specific_menu_at_pointer() {
    let mut t = TestApp::new(Demo::default(), 30, 8);
    t.render().unwrap();
    t.right_click(3, 1);
    assert_eq!(t.app().menu, Some((1, 3, 1)));
    let s = t.render().unwrap();
    assert!(s.contains("Expand") && s.contains("Delete"), "{s}");
    assert!(!s.contains("Open"));
    t.press("down");
    t.press("enter");
    assert_eq!(t.app().ran, vec!["delete"]);
    assert_eq!(t.app().menu, None);
}

#[test]
fn menu_closes_on_esc_and_outside_click() {
    let mut t = TestApp::new(Demo::default(), 30, 8);
    t.render().unwrap();
    t.right_click(2, 0);
    t.render().unwrap();
    t.press("esc");
    assert_eq!(t.app().menu, None);
    t.right_click(2, 0);
    t.render().unwrap();
    t.click(28, 7);
    assert_eq!(t.app().menu, None);
    assert!(t.app().ran.is_empty());
}
