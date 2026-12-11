//! Paste, hardware cursor and mouse behaviour of the built-in focusable widgets.

use cascivo_tui::prelude::*;
use cascivo_tui::widgets::Col;

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    Press,
    Text(String),
    Sel(usize),
    Act(usize),
    Tab(usize),
}

#[derive(Clone, Copy)]
enum Kind {
    /// An input on row 0 and a button on row 1.
    Form,
    List,
    Table,
    Tabs,
}

struct Demo {
    kind: Kind,
    presses: u32,
    value: String,
    cursor: Cursor,
    scroll: Scroll,
    sel: usize,
    acted: Option<usize>,
    tab: usize,
}

impl Demo {
    fn new(kind: Kind) -> Self {
        Self {
            kind,
            presses: 0,
            value: String::new(),
            cursor: Cursor::default(),
            scroll: Scroll::default(),
            sel: 0,
            acted: None,
            tab: 0,
        }
    }
}

impl App for Demo {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        match m {
            Msg::Press => self.presses += 1,
            Msg::Text(s) => self.value = s,
            Msg::Sel(i) => self.sel = i,
            Msg::Act(i) => self.acted = Some(i),
            Msg::Tab(i) => self.tab = i,
        }
        Cmd::None
    }
    fn view(&self) -> Node<Msg> {
        let items: Vec<String> = (0..10).map(|i| format!("item{i}")).collect();
        match self.kind {
            Kind::Form => col(
                "",
                [
                    input(&self.value, "type", Msg::Text)
                        .cursor(&self.cursor)
                        .id("in"),
                    button("Go", Msg::Press).id("btn"),
                ],
            ),
            Kind::List => col(
                "",
                [list(items, self.sel, Msg::Sel)
                    .on_activate(Msg::Act)
                    .scroll(&self.scroll)
                    .class("grow")
                    .id("w")],
            ),
            Kind::Table => col(
                "",
                [table(
                    &["Name", "Qty"],
                    items.into_iter().map(|s| vec![s, "1".into()]).collect(),
                    &[Col::Grow(1), Col::Fixed(4)],
                    self.sel,
                    Msg::Sel,
                )
                .on_activate(Msg::Act)
                .scroll(&self.scroll)
                .class("grow")
                .id("w")],
            ),
            Kind::Tabs => col(
                "",
                [tabs(&["One", "Two", "Three"], self.tab, Msg::Tab).id("w")],
            ),
        }
    }
}

fn app(kind: Kind, cols: u16, rows: u16) -> TestApp<Demo> {
    TestApp::new(Demo::new(kind), cols, rows)
}

#[test]
fn paste_inserts_at_cursor_and_drops_newlines() {
    let mut t = app(Kind::Form, 20, 3);
    t.type_text("ad");
    t.press("left"); // cursor between a and d
    t.paste("b\r\nc\t");
    assert_eq!(t.app().value, "abcd");
    // The cursor sits after the pasted text: typing continues there.
    t.type_text("X");
    assert_eq!(t.app().value, "abcXd");
}

#[test]
fn paste_into_fresh_input_appends() {
    let mut t = app(Kind::Form, 20, 3);
    t.paste("héllo\n");
    assert_eq!(t.app().value, "héllo");
    t.type_text("!");
    assert_eq!(t.app().value, "héllo!");
    // Only control characters: nothing to insert.
    t.paste("\n\n");
    assert_eq!(t.app().value, "héllo!");
}

#[test]
fn hardware_cursor_follows_focus() {
    let mut t = app(Kind::Form, 20, 3);
    assert_eq!(t.focused(), Some("in"));
    assert_eq!(t.cursor(), Some((0, 0)));
    t.type_text("ab");
    assert_eq!(t.cursor(), Some((2, 0)));
    t.press("home");
    assert_eq!(t.cursor(), Some((0, 0)));
    t.press("tab");
    assert_eq!(t.focused(), Some("btn"));
    assert_eq!(t.cursor(), None);
}

#[test]
fn click_in_input_moves_cursor() {
    let mut t = app(Kind::Form, 20, 3);
    t.type_text("abcd");
    t.click(1, 0);
    t.type_text("X");
    assert_eq!(t.app().value, "aXbcd");
    // Past the end of the text goes to the end.
    t.click(15, 0);
    t.type_text("Z");
    assert_eq!(t.app().value, "aXbcdZ");
}

#[test]
fn click_in_input_handles_wide_chars() {
    let mut t = app(Kind::Form, 20, 3);
    t.type_text("日本x");
    // Columns 0-1 are 日, 2-3 are 本: the second half of a wide char hits that char.
    t.click(3, 0);
    t.type_text("_");
    assert_eq!(t.app().value, "日_本x");
}

#[test]
fn click_focuses_the_widget() {
    let mut t = app(Kind::Form, 20, 3);
    t.click(1, 1);
    assert_eq!(t.focused(), Some("btn"));
    t.click(1, 0);
    assert_eq!(t.focused(), Some("in"));
}

#[test]
fn button_click_presses() {
    let mut t = app(Kind::Form, 20, 3);
    t.click(1, 1);
    assert_eq!(t.app().presses, 1);
    t.right_click(1, 1);
    assert_eq!(t.app().presses, 1);
}

#[test]
fn list_click_selects_and_second_click_activates() {
    let mut t = app(Kind::List, 12, 4);
    t.click(2, 2);
    assert_eq!(t.app().sel, 2);
    assert_eq!(t.app().acted, None);
    t.click(2, 2);
    assert_eq!(t.app().acted, Some(2));
}

#[test]
fn list_click_accounts_for_scroll() {
    let mut t = app(Kind::List, 12, 4);
    for _ in 0..6 {
        t.press("j");
    }
    assert_eq!(t.app().sel, 6);
    assert_eq!(t.app().scroll.offset(), 3);
    t.click(2, 0); // first visible row is item3
    assert_eq!(t.app().sel, 3);
}

#[test]
fn list_wheel_moves_selection_and_clamps() {
    let mut t = app(Kind::List, 12, 4);
    t.wheel(2, 1, 3);
    assert_eq!(t.app().sel, 3);
    t.wheel(2, 1, -1);
    assert_eq!(t.app().sel, 2);
    t.wheel(2, 1, -10);
    assert_eq!(t.app().sel, 0);
    t.wheel(2, 1, 50);
    assert_eq!(t.app().sel, 9);
}

#[test]
fn list_right_click_selects_row() {
    let mut t = app(Kind::List, 12, 4);
    t.right_click(2, 1);
    assert_eq!(t.app().sel, 1);
    assert_eq!(t.app().acted, None);
}

#[test]
fn table_click_skips_header() {
    let mut t = app(Kind::Table, 14, 5);
    t.click(2, 0); // header: nothing
    assert_eq!(t.app().sel, 0);
    assert_eq!(t.app().acted, None);
    t.click(2, 3); // body row 2
    assert_eq!(t.app().sel, 2);
    t.click(2, 3);
    assert_eq!(t.app().acted, Some(2));
}

#[test]
fn table_click_after_scroll_and_wheel() {
    let mut t = app(Kind::Table, 14, 5); // 4 body rows
    for _ in 0..7 {
        t.press("j");
    }
    assert_eq!(t.app().scroll.offset(), 4);
    t.click(2, 1); // first body row is item4
    assert_eq!(t.app().sel, 4);
    t.wheel(2, 2, 1);
    assert_eq!(t.app().sel, 5);
}

#[test]
fn tabs_click_selects_tab_under_pointer() {
    let mut t = app(Kind::Tabs, 24, 2);
    // " One " is columns 0-4, gap at 5, " Two " is 6-10, gap 11, " Three " 12-18.
    t.click(7, 0);
    assert_eq!(t.app().tab, 1);
    t.click(14, 0);
    assert_eq!(t.app().tab, 2);
    t.click(5, 0); // the gap
    assert_eq!(t.app().tab, 2);
    t.click(1, 0);
    assert_eq!(t.app().tab, 0);
}
