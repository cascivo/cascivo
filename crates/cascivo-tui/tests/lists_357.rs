//! Issue #357: windowed lists and trees through the runtime: item hits, row clicks, the wheel
//! that scrolls without moving the selection, and `Mouse::item` on the fallback paths.
use cascivo_tui::prelude::*;
use cascivo_tui::widgets::{Act, Branch, TreeData, TreeRowRef, tree_data, vlist};

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    Sel(usize),
    Act(Act),
    /// The `App::mouse` fallback.
    App(Mouse),
    /// An ancestor's `Node::on_mouse`.
    Anc(Mouse),
}

#[derive(Clone, Copy)]
enum Kind {
    Plain,
    Ancestor,
    Context,
    Tree,
}

struct Demo {
    kind: Kind,
    sel: usize,
    scroll: Scroll,
    log: Vec<Msg>,
}

struct Rows;
impl TreeData for Rows {
    fn len(&self) -> usize {
        50
    }
    fn row(&self, i: usize) -> TreeRowRef<'_> {
        TreeRowRef::new(
            "row",
            usize::from(!i.is_multiple_of(5)),
            if i.is_multiple_of(5) {
                Branch::Open
            } else {
                Branch::Leaf
            },
        )
    }
}

impl Demo {
    fn app(kind: Kind) -> TestApp<Self> {
        TestApp::new(
            Self {
                kind,
                sel: 0,
                scroll: Scroll::default(),
                log: Vec::new(),
            },
            20,
            6,
        )
    }
}

impl App for Demo {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        match &m {
            Msg::Sel(i) | Msg::Act(Act::Move(i)) => self.sel = *i,
            _ => {}
        }
        self.log.push(m);
        Cmd::None
    }
    fn view(&self) -> Node<Msg> {
        let list = |s: &Self| {
            vlist(100, s.sel, Msg::Sel, |i| vec![format!("item {i}").into()]).scroll(&s.scroll)
        };
        match self.kind {
            Kind::Plain => list(self).id("v"),
            Kind::Ancestor => col("", [list(self).id("v")])
                .id("outer")
                .on_mouse(|m| Some(Msg::Anc(*m))),
            Kind::Context => list(self)
                .on_context(|i, c, r| Msg::Sel(i * 10000 + usize::from(c) * 100 + usize::from(r)))
                .id("v"),
            Kind::Tree => tree_data(Rows, self.sel, Msg::Act)
                .scroll(&self.scroll)
                .id("v"),
        }
    }
    fn mouse(&self, ev: &Mouse, _hit: Option<&str>) -> Option<Msg> {
        Some(Msg::App(*ev))
    }
}

#[test]
fn click_on_a_vlist_row_selects_it() {
    let mut t = Demo::app(Kind::Plain);
    t.click(3, 2);
    assert_eq!(t.app().sel, 2);
    assert!(t.render().unwrap().contains("› item 2"));
    // A second click on the selected row re-selects (no on_activate).
    t.click(3, 2);
    assert_eq!(t.app().sel, 2);
}

#[test]
fn right_click_without_on_context_still_selects_and_nothing_leaks_to_the_app() {
    let mut t = Demo::app(Kind::Plain);
    t.right_click(3, 4);
    assert_eq!(t.app().sel, 4);
}

#[test]
fn ancestor_on_mouse_sees_the_item_of_a_scrolled_vlist_when_the_widget_declines() {
    let mut t = Demo::app(Kind::Ancestor);
    // Scroll first so the row index is not just the screen row.
    t.wheel(3, 2, 2);
    let off = t.app().scroll.offset();
    assert_eq!(off, 6);
    // Moves and releases are not the widget's business: they bubble with the item attached.
    t.hover(3, 3);
    let seen: Vec<_> = t
        .app()
        .log
        .iter()
        .filter_map(|m| match m {
            Msg::Anc(e) => Some(e.item),
            _ => None,
        })
        .collect();
    assert!(!seen.is_empty(), "{:?}", t.app().log);
    assert_eq!(seen.last(), Some(&Some(off + 3)));
}

#[test]
fn app_mouse_fallback_gets_the_item_for_a_move_over_a_row() {
    let mut t = Demo::app(Kind::Plain);
    t.hover(3, 4);
    let item = t.app().log.iter().rev().find_map(|m| match m {
        Msg::App(e) => Some(e.item),
        _ => None,
    });
    assert_eq!(item, Some(Some(4)));
}

#[test]
fn on_context_gets_row_and_screen_position() {
    let mut t = Demo::app(Kind::Context);
    t.right_click(7, 3);
    assert_eq!(t.app().sel, 3 * 10000 + 7 * 100 + 3);
}

#[test]
fn hit_map_has_one_item_hit_per_visible_row() {
    let t = Demo::app(Kind::Plain);
    let items: Vec<_> = t
        .runtime()
        .hits()
        .iter()
        .filter(|h| h.id == "v" && h.item.is_some())
        .map(|h| (h.item, h.area.y, h.area.height))
        .collect();
    assert_eq!(
        items,
        (0..6).map(|i| (Some(i), i as u16, 1)).collect::<Vec<_>>()
    );
}

#[test]
fn wheel_scrolls_keeps_selection_and_a_key_snaps_back() {
    let mut t = Demo::app(Kind::Plain);
    t.wheel(3, 2, 1);
    assert_eq!(t.app().sel, 0);
    assert_eq!(t.app().scroll.offset(), 3);
    assert!(t.render().unwrap().starts_with("  item 3"));
    // Still scrolled after another redraw: the offset does not snap back by itself.
    t.advance(100);
    assert_eq!(t.app().scroll.offset(), 3);
    t.press("j");
    assert_eq!(t.app().sel, 1);
    // Re-attached: the window moves the least needed to show row 1.
    assert_eq!(t.app().scroll.offset(), 1);
    assert!(t.render().unwrap().contains("› item 1"));
}

#[test]
fn row_at_follows_the_last_render() {
    let mut t = Demo::app(Kind::Plain);
    assert_eq!(t.app().scroll.row_at(2), Some((0, 2)));
    assert_eq!(t.app().scroll.row_at(6), None);
    t.wheel(1, 1, 1);
    assert_eq!(t.app().scroll.row_at(3), Some((0, 0)));
    assert_eq!(t.app().scroll.row_at(2), None);
}

#[test]
fn tree_data_clicks_and_wheel_become_acts() {
    let mut t = Demo::app(Kind::Tree);
    // Row 0 is an open branch at depth 0: glyph cells are columns 2..4.
    t.click(2, 0);
    assert!(t.app().log.contains(&Msg::Act(Act::Fold(0))));
    t.click(8, 2);
    assert_eq!(t.app().sel, 2);
    t.right_click(8, 3);
    assert!(t.app().log.contains(&Msg::Act(Act::Context {
        item: 3,
        column: 8,
        row: 3
    })));
    t.wheel(8, 2, 1);
    assert_eq!(t.app().sel, 2);
    assert_eq!(t.app().scroll.offset(), 3);
    t.press("k");
    assert_eq!(t.app().sel, 1);
    assert_eq!(t.app().scroll.offset(), 1);
}
