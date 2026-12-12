//! Mouse routing through the runtime (issue #352): hit map, focus on click, bubbling,
//! capture, wheel, hover, right click, modal scope, overlays and the `App::mouse` fallback.
use cascivo_tui::prelude::*;
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{MouseButton, MouseEventKind};
use ratatui::layout::Rect;
use ratatui::style::Style;

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    /// A node (by label) took the event.
    Got(&'static str, Mouse),
    /// The app's `mouse` fallback, with the hit id.
    App(Option<String>, Mouse),
}

/// A leaf that reports mouse events under its label when `take` is set.
struct Probe {
    label: &'static str,
    focusable: bool,
    take: bool,
    size: (u16, u16),
}

impl Probe {
    fn new(label: &'static str) -> Self {
        Self {
            label,
            focusable: false,
            take: true,
            size: (0, 0),
        }
    }
    fn focusable(mut self) -> Self {
        self.focusable = true;
        self
    }
    fn passive(mut self) -> Self {
        self.take = false;
        self
    }
    fn size(mut self, w: u16, h: u16) -> Self {
        self.size = (w, h);
        self
    }
}

impl Widget<Msg> for Probe {
    fn render(&self, a: Rect, b: &mut Buffer, _: &RenderCx<'_>) {
        b.set_string(a.x, a.y, self.label, Style::new());
    }
    fn intrinsic(&self, axis: ratatui::layout::Direction) -> u16 {
        match axis {
            ratatui::layout::Direction::Horizontal => self.size.0,
            ratatui::layout::Direction::Vertical => self.size.1,
        }
    }
    fn focusable(&self) -> bool {
        self.focusable
    }
    fn on_mouse(&self, ev: &Mouse) -> Option<Msg> {
        self.take.then_some(Msg::Got(self.label, *ev))
    }
}

struct Demo {
    view: fn() -> Node<Msg>,
    log: Vec<Msg>,
}

impl Demo {
    fn app(view: fn() -> Node<Msg>) -> TestApp<Self> {
        TestApp::new(
            Self {
                view,
                log: Vec::new(),
            },
            30,
            12,
        )
    }
}

impl App for Demo {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        self.log.push(m);
        Cmd::None
    }
    fn view(&self) -> Node<Msg> {
        (self.view)()
    }
    fn mouse(&self, ev: &Mouse, hit: Option<&str>) -> Option<Msg> {
        Some(Msg::App(hit.map(str::to_owned), *ev))
    }
}

fn who(t: &TestApp<Demo>) -> Vec<&'static str> {
    t.app()
        .log
        .iter()
        .filter_map(|m| match m {
            Msg::Got(w, _) => Some(*w),
            Msg::App(..) => None,
        })
        .collect()
}

/// Three 3-row bands: a focusable button, a plain leaf and a leaf that declines mouse events.
fn bands() -> Node<Msg> {
    col(
        "",
        [
            Node::leaf("h-3", Probe::new("btn").focusable()).id("btn"),
            Node::leaf("h-3", Probe::new("plain")).id("plain"),
            Node::leaf("h-3", Probe::new("decline").passive()).id("decline"),
        ],
    )
}

#[test]
fn click_focuses_a_focusable_node_before_its_handler_runs() {
    let mut t = Demo::app(bands);
    t.click(2, 1);
    assert_eq!(t.focused(), Some("btn"));
    assert_eq!(who(&t), ["btn", "btn"]); // Down and Up
    assert!(matches!(
        t.app().log.first(),
        Some(Msg::Got("btn", m)) if m.is_click()
    ));
}

#[test]
fn click_moves_focus_between_nodes() {
    fn two() -> Node<Msg> {
        col(
            "",
            [
                Node::leaf("h-2", Probe::new("a").focusable()).id("a"),
                Node::leaf("h-2", Probe::new("b").focusable()).id("b"),
            ],
        )
    }
    let mut t = Demo::app(two);
    assert_eq!(t.focused(), Some("a"));
    t.click(1, 3);
    assert_eq!(t.focused(), Some("b"));
    t.click(1, 0);
    assert_eq!(t.focused(), Some("a"));
}

#[test]
fn click_on_a_non_focusable_leaf_routes_to_it_without_moving_focus() {
    let mut t = Demo::app(bands);
    t.click(2, 4);
    assert_eq!(who(&t), ["plain", "plain"]);
    assert_eq!(t.focused(), Some("btn"));
}

#[test]
fn leaf_declining_bubbles_to_the_nearest_ancestor_with_an_id() {
    fn nested() -> Node<Msg> {
        let inner = col(
            "h-6",
            [Node::leaf("h-3", Probe::new("decline").passive()).id("leaf")],
        )
        .id("inner")
        .on_mouse(|m| Some(Msg::Got("inner", *m)));
        col("", [inner])
            .id("outer")
            .on_mouse(|m| Some(Msg::Got("outer", *m)))
    }
    let mut t = Demo::app(nested);
    t.click(1, 1);
    // Nearest id'd ancestor wins; the outer handler never sees it.
    assert_eq!(who(&t), ["inner", "inner"]);
    // Below the inner box (still in outer) the outer takes it.
    t.click(1, 9);
    assert_eq!(who(&t).last(), Some(&"outer"));
}

#[test]
fn containers_without_a_handler_are_skipped_while_bubbling() {
    fn nested() -> Node<Msg> {
        let mid = col(
            "h-6",
            [Node::leaf("h-3", Probe::new("decline").passive()).id("leaf")],
        )
        .id("mid");
        col("", [mid])
            .id("top")
            .on_mouse(|m| Some(Msg::Got("top", *m)))
    }
    let mut t = Demo::app(nested);
    t.click(1, 1);
    assert_eq!(who(&t), ["top", "top"]);
}

#[test]
fn unhandled_goes_to_app_mouse_with_the_hit_id() {
    let mut t = Demo::app(bands);
    t.click(1, 7); // "decline" band
    let log = &t.app().log;
    assert!(matches!(
        log.first(),
        Some(Msg::App(Some(id), m)) if id == "decline" && m.is_click()
    ));
    // Empty space below the bands: no hit id, the area is the whole screen.
    t.click(1, 11);
    assert!(matches!(
        t.app().log.iter().rev().nth(1),
        Some(Msg::App(None, m)) if m.area == Rect::new(0, 0, 30, 12)
    ));
}

#[test]
fn mouse_area_is_the_inner_rect_and_local_is_relative_to_it() {
    fn boxed() -> Node<Msg> {
        col(
            "p-1",
            [Node::leaf("h-5 w-10 border", Probe::new("box")).id("box")],
        )
    }
    let mut t = Demo::app(boxed);
    let hit = t
        .runtime()
        .hits()
        .iter()
        .find(|h| h.id == "box")
        .cloned()
        .expect("box in hit map");
    assert_eq!(hit.inner, Rect::new(hit.area.x + 1, hit.area.y + 1, 8, 3));
    t.mouse(
        MouseEventKind::Down(MouseButton::Left),
        hit.inner.x + 2,
        hit.inner.y + 1,
    );
    let Some(Msg::Got(_, m)) = t.app().log.first() else {
        panic!("no event: {:?}", t.app().log)
    };
    assert_eq!(m.area, hit.inner);
    assert_eq!(m.local(), Some((2, 1)));
    // A press on the border still hits the node, but is outside its inner rect.
    t.mouse(
        MouseEventKind::Down(MouseButton::Left),
        hit.area.x,
        hit.area.y,
    );
    let Some(Msg::Got(_, m)) = t.app().log.last() else {
        panic!("no event")
    };
    assert_eq!(m.local(), None);
}

#[test]
fn drag_is_captured_by_the_pressed_node_and_release_ends_the_capture() {
    let mut t = Demo::app(bands);
    // Press in "plain" (rows 3-5), drag down into "decline" and out to empty space, release.
    t.mouse(MouseEventKind::Down(MouseButton::Left), 2, 4);
    t.mouse(MouseEventKind::Drag(MouseButton::Left), 2, 7);
    t.mouse(MouseEventKind::Drag(MouseButton::Left), 2, 11);
    t.mouse(MouseEventKind::Up(MouseButton::Left), 2, 11);
    assert_eq!(who(&t), ["plain"; 4]);
    let Some(Msg::Got(_, m)) = t.app().log.get(2) else {
        panic!("no drag")
    };
    assert_eq!(
        m.local(),
        None,
        "pointer left the node but it kept the drag"
    );
    // Capture is over: a drag now goes to whatever is under the pointer.
    t.mouse(MouseEventKind::Drag(MouseButton::Left), 2, 7);
    assert!(matches!(t.app().log.last(), Some(Msg::App(Some(id), _)) if id == "decline"));
}

#[test]
fn wheel_goes_to_the_node_under_the_pointer_not_the_focused_one() {
    let mut t = Demo::app(bands);
    assert_eq!(t.focused(), Some("btn"));
    t.wheel(2, 4, 2);
    assert_eq!(who(&t), ["plain", "plain"]);
    let Some(Msg::Got(_, m)) = t.app().log.first() else {
        panic!("no wheel")
    };
    assert_eq!(m.wheel(), Some(1));
    t.wheel(2, 4, -1);
    assert!(matches!(
        t.app().log.last(),
        Some(Msg::Got("plain", m)) if m.wheel() == Some(-1)
    ));
    assert_eq!(t.focused(), Some("btn"));
}

#[test]
fn hover_tracks_the_node_under_the_pointer_and_redraws_on_change() {
    let mut t = Demo::app(bands);
    assert_eq!(t.runtime().hovered(), None);
    t.hover(1, 1);
    assert_eq!(t.runtime().hovered(), Some("btn"));
    t.hover(1, 4);
    assert_eq!(t.runtime().hovered(), Some("plain"));
    t.hover(1, 11);
    assert_eq!(t.runtime().hovered(), None);
}

/// Nothing handles mouse events here, so a redraw can only come from the hover change.
struct Quiet;

impl App for Quiet {
    type Msg = ();
    fn update(&mut self, (): ()) -> Cmd<()> {
        Cmd::None
    }
    fn view(&self) -> Node<()> {
        col("", [Node::leaf("h-3", Quiet).id("q")])
    }
}

impl Widget<()> for Quiet {
    fn render(&self, _: Rect, _: &mut Buffer, _: &RenderCx<'_>) {}
}

#[test]
fn hover_change_alone_asks_for_a_redraw_and_staying_put_does_not() {
    use ratatui::crossterm::event::{Event, KeyModifiers, MouseEvent};
    use std::time::Duration;
    let area = Rect::new(0, 0, 30, 6);
    let mut rt = Runtime::new(Quiet, Theme::default(), 30, 6);
    rt.start(Duration::ZERO);
    rt.draw(area, &mut Buffer::empty(area)).unwrap();
    let mv = |x, y| {
        Event::Mouse(MouseEvent {
            kind: MouseEventKind::Moved,
            column: x,
            row: y,
            modifiers: KeyModifiers::NONE,
        })
    };
    assert!(rt.step(mv(1, 1), Duration::ZERO).redraw, "entered q");
    assert_eq!(rt.hovered(), Some("q"));
    assert!(!rt.step(mv(2, 2), Duration::ZERO).redraw, "still over q");
    assert!(rt.step(mv(1, 5), Duration::ZERO).redraw, "left q");
    assert_eq!(rt.hovered(), None);
}

#[test]
fn right_click_is_routed_and_does_not_move_focus() {
    fn two() -> Node<Msg> {
        col(
            "",
            [
                Node::leaf("h-2", Probe::new("a").focusable()).id("a"),
                Node::leaf("h-2", Probe::new("b").focusable()).id("b"),
            ],
        )
    }
    let mut t = Demo::app(two);
    t.right_click(1, 3);
    assert_eq!(t.focused(), Some("a"));
    assert!(matches!(
        t.app().log.first(),
        Some(Msg::Got("b", m)) if m.is_right_click()
    ));
}

/// Flow content plus a modal in the middle; the page underneath has handlers too.
fn modal_view() -> Node<Msg> {
    let dialog = col(
        "border w-12 h-5",
        [Node::leaf("h-1", Probe::new("ok").focusable()).id("ok")],
    )
    .id("dialog")
    .trap(|_| None)
    .on_mouse(|m| Some(Msg::Got("dialog", *m)))
    .overlay(Placement::Center);
    col(
        "",
        [
            Node::leaf("h-4", Probe::new("page").focusable()).id("page"),
            Node::leaf("h-4", Probe::new("page2")).id("page2"),
            dialog,
        ],
    )
}

#[test]
fn modal_hides_the_page_and_outside_clicks_go_to_the_modal_root() {
    let mut t = Demo::app(modal_view);
    // Page band at the top-left is outside the centred dialog.
    t.click(1, 1);
    assert_eq!(
        who(&t),
        ["dialog", "dialog"],
        "outside click reaches the modal root"
    );
    assert!(
        matches!(t.focused(), Some("dialog" | "ok")),
        "page node must not take focus, got {:?}",
        t.focused()
    );
    assert_eq!(
        t.runtime().hovered(),
        None,
        "nodes under the modal are not hit"
    );
    // Inside the dialog's own button: its node first.
    let ok = t
        .runtime()
        .hits()
        .iter()
        .find(|h| h.id == "ok")
        .cloned()
        .expect("ok");
    t.click(ok.area.x, ok.area.y);
    assert_eq!(who(&t)[2], "ok");
}

#[test]
fn overlay_sibling_wins_over_the_flow_node_beneath() {
    fn over() -> Node<Msg> {
        col(
            "",
            [
                Node::leaf("h-6", Probe::new("flow")).id("flow"),
                Node::leaf("", Probe::new("pop").size(6, 2))
                    .id("pop")
                    .overlay(Placement::Center),
            ],
        )
    }
    let mut t = Demo::app(over);
    let pop = t
        .runtime()
        .hits()
        .iter()
        .find(|h| h.id == "pop")
        .cloned()
        .expect("pop");
    t.click(pop.area.x, pop.area.y);
    assert_eq!(who(&t), ["pop", "pop"]);
    t.click(0, 0);
    assert_eq!(who(&t).last(), Some(&"flow"));
}
