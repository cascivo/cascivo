//! A host with its own event loop drives a widget's paste, mouse and cursor through the public
//! `Node` / `LayoutOut` API, without `Runtime` (issue #362, item 10).
use cascivo_tui::events::hit_test;
use cascivo_tui::prelude::*;
use cascivo_tui::widgets::{Cursor, input};
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{MouseButton, MouseEventKind};
use ratatui::layout::Rect;

fn view(value: &str, cur: &Cursor) -> Node<String> {
    col("p-1", [input(value, "", |s| s).cursor(cur).id("name")])
}

#[test]
fn own_loop_routes_paste_mouse_and_cursor() {
    let cur = Cursor::default();
    let area = Rect::new(0, 0, 20, 3);
    let theme = Theme::default();
    let mut value = String::from("hello");

    // 1. Render with the field focused; the layout returns hits and the caret position.
    let root = view(&value, &cur);
    let mut buf = Buffer::empty(area);
    let out = cascivo_tui::layout::render(&root, area, &mut buf, &theme, Some("name")).unwrap();
    // Caret after "hello", inside the 1-cell padding: the host shows it with
    // `Frame::set_cursor_position` (or hides it on `None`).
    assert_eq!(out.cursor, Some((6, 1)));

    // 2. Paste goes to the focused node: find it by id, call `Node::on_paste`.
    let node = *root.path("name").last().unwrap();
    value = node.on_paste(" world").unwrap();
    assert_eq!(value, "hello world");

    // 3. Mouse: hit-test the screen position, build a `Mouse` with the hit's inner rect,
    //    call `Node::handle_mouse` on that node (bubble to ancestors on `None`).
    let root = view(&value, &cur);
    let mut buf = Buffer::empty(area);
    let out = cascivo_tui::layout::render(&root, area, &mut buf, &theme, Some("name")).unwrap();
    let hit = hit_test(&out.hits, 3, 1).unwrap();
    assert_eq!(hit.id, "name");
    let ev = Mouse::new(MouseEventKind::Down(MouseButton::Left), 3, 1, hit.inner);
    let node = *root.path(&hit.id).last().unwrap();
    assert!(node.handle_mouse(&ev).is_some());
    assert_eq!(cur.get(), Some(2));

    // 4. The next frame puts the caret where the click left it.
    let root = view(&value, &cur);
    let mut buf = Buffer::empty(area);
    let out = cascivo_tui::layout::render(&root, area, &mut buf, &theme, Some("name")).unwrap();
    assert_eq!(out.cursor, Some((3, 1)));
}
