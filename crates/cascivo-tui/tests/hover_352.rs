use cascivo_tui::prelude::*;
use ratatui::{buffer::Buffer, layout::Rect};

fn node() -> Node {
    col(
        "",
        [
            text("a").class("hover:bold").into(),
            col("hover:text-accent", [text("b").into()]).id("b"),
            col("hover:bg-selection", [text("c").into()]).id("c"),
        ],
    )
}

#[test]
fn hover_variant_applies_only_to_the_hovered_id() {
    let area = Rect::new(0, 0, 4, 3);
    let n = node();
    let mut cold = Buffer::empty(area);
    render_with(&n, area, &mut cold, &Theme::default(), None, None).unwrap();
    let mut hot = Buffer::empty(area);
    render_with(&n, area, &mut hot, &Theme::default(), None, Some("c")).unwrap();
    assert_ne!(cold[(0, 2)].style(), hot[(0, 2)].style());
    assert_eq!(cold[(0, 1)].style(), hot[(0, 1)].style());
}

#[test]
fn hover_rejects_layout_classes() {
    assert!(cascivo_tui::class::parse("hover:w-4").is_err());
    assert!(cascivo_tui::class::parse("hover:text-accent hover:bold").is_ok());
}

struct App1;
impl App for App1 {
    type Msg = ();
    fn update(&mut self, _: ()) -> Cmd<()> {
        Cmd::none()
    }
    fn view(&self) -> Node<()> {
        col(
            "",
            [col("w-3 hover:bg-selection", [text("hi").into()]).id("x")],
        )
    }
}

#[test]
fn runtime_hover_repaints_the_node() {
    let mut t = TestApp::new(App1, 6, 2);
    t.render().unwrap();
    let before = t.cell(0, 0);
    t.hover(0, 0);
    t.render().unwrap();
    assert_ne!(before, t.cell(0, 0));
    t.hover(5, 1);
    t.render().unwrap();
    assert_eq!(before, t.cell(0, 0));
}
