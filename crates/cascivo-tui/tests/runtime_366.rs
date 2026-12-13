//! Runtime additions of issue #366 (G–K): a driver over an app's own tree, a public click
//! counter, cursor-shape writers, suspend hooks and snapshot formats over a plain `Buffer`.
use std::time::Duration;

use cascivo_tui::driver::{DrawCx, Driver, EventCx, Painted, Surface};
use cascivo_tui::events::{CLICK_INTERVAL, ClickCounter, Hit};
use cascivo_tui::prelude::*;
use cascivo_tui::term::{CursorShape, reset_cursor_shape, set_cursor_shape};
use cascivo_tui::testing::{
    PlainText, RoleLayers, SnapshotFormat as _, assert_buffer_snapshot, plain_text, role_layers,
};
use cascivo_tui::{SuspendHooks, suspend_terminal_with};
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{
    Event, KeyCode, KeyEvent, KeyModifiers, MouseButton, MouseEvent, MouseEventKind,
};
use ratatui::layout::Rect;

const DOWN: MouseEventKind = MouseEventKind::Down(MouseButton::Left);

// G: an app that paints with plain ratatui calls and keeps its own tree.
#[derive(Default)]
struct Grid {
    picked: Vec<(usize, u8)>,
}

#[derive(Debug)]
enum Gm {
    Pick(usize, u8),
    Beep,
}

impl Surface for Grid {
    type Msg = Gm;
    fn update(&mut self, m: Gm) -> Cmd<Gm> {
        match m {
            Gm::Pick(i, n) => {
                self.picked.push((i, n));
                Cmd::none()
            }
            Gm::Beep => Cmd::emit(b"\x07".to_vec()),
        }
    }
    fn render(&mut self, area: Rect, buf: &mut Buffer, cx: &DrawCx<'_>) -> Painted {
        let mut p = Painted::default();
        for i in 0..3u16 {
            let id = format!("cell{i}");
            let mark = if cx.focused == Some(id.as_str()) {
                '>'
            } else {
                ' '
            };
            buf.set_string(
                area.x,
                area.y + i,
                format!("{mark}cell {i}"),
                ratatui::style::Style::new(),
            );
            let r = Rect::new(area.x, area.y + i, area.width, 1);
            p.hits.push(Hit {
                id: id.clone(),
                area: r,
                inner: r,
                item: Some(usize::from(i)),
            });
            p.focus.push(id);
        }
        p
    }
    fn event(&mut self, ev: &Event, cx: &EventCx<'_>) -> Option<Gm> {
        match ev {
            Event::Key(k) if k.code == KeyCode::Char('b') => Some(Gm::Beep),
            Event::Mouse(_) => {
                let m = cx.mouse?;
                if m.is_click() {
                    Some(Gm::Pick(m.item?, m.clicks))
                } else {
                    None
                }
            }
            _ => None,
        }
    }
}

fn frame(d: &mut Driver<Grid>) -> Buffer {
    let mut b = Buffer::empty(Rect::new(0, 0, 8, 3));
    d.draw(b.area, &mut b);
    b
}

fn at(kind: MouseEventKind, row: u16) -> Event {
    Event::Mouse(MouseEvent {
        kind,
        column: 2,
        row,
        modifiers: KeyModifiers::NONE,
    })
}

#[test]
fn driver_routes_an_own_tree_with_focus_hover_clicks_and_emit() {
    let mut d = Driver::new(Grid::default(), Theme::default(), 8, 3);
    d.start(Duration::ZERO);
    assert_eq!(plain_text(&frame(&mut d)), ">cell 0\n cell 1\n cell 2");
    d.step(
        Event::Key(KeyEvent::new(KeyCode::Tab, KeyModifiers::NONE)),
        Duration::ZERO,
    );
    assert_eq!(d.focused(), Some("cell1"));
    d.step(at(MouseEventKind::Moved, 2), Duration::ZERO);
    assert_eq!(d.hovered(), Some("cell2"));
    d.step(at(DOWN, 2), Duration::from_millis(0));
    d.step(at(DOWN, 2), Duration::from_millis(50));
    assert_eq!(d.focused(), Some("cell2"));
    assert_eq!(d.surface().picked, [(2, 1), (2, 2)]);
    assert_eq!(plain_text(&frame(&mut d)), " cell 0\n cell 1\n>cell 2");
    d.step(
        Event::Key(KeyEvent::new(KeyCode::Char('b'), KeyModifiers::NONE)),
        Duration::ZERO,
    );
    assert_eq!(d.take_emitted(), [b"\x07".to_vec()]);
    assert_eq!(d.stats().draws, 2);
}

// H
#[test]
fn click_counter_counts_to_three_then_restarts() {
    let mut c = ClickCounter::new();
    let t = Duration::from_millis;
    assert_eq!(c.count(DOWN, 1, t(0)), 1);
    assert_eq!(c.count(DOWN, 1, t(100)), 2);
    assert_eq!(c.count(DOWN, 1, t(200)), 3);
    assert_eq!(c.count(DOWN, 1, t(300)), 1);
    // Too late, another button, a move.
    assert_eq!(c.count(DOWN, 1, t(300) + CLICK_INTERVAL + t(1)), 1);
    assert_eq!(
        c.count(MouseEventKind::Down(MouseButton::Right), 1, t(900)),
        1
    );
    assert_eq!(c.count(MouseEventKind::Moved, 1, t(900)), 0);
    assert_eq!(c.last(), 1);
    c.reset();
    assert_eq!(c.last(), 0);
    let mut slow = ClickCounter::with_interval(Duration::from_secs(2));
    slow.count(DOWN, "x", t(0));
    assert_eq!(slow.count(DOWN, "x", t(1500)), 2);
}

// I
#[test]
fn cursor_shape_writers_emit_decscusr() {
    let mut out = Vec::new();
    set_cursor_shape(&mut out, CursorShape::Underline, true).unwrap();
    set_cursor_shape(&mut out, CursorShape::Block, false).unwrap();
    reset_cursor_shape(&mut out).unwrap();
    assert_eq!(out, b"\x1b[3 q\x1b[2 q\x1b[0 q");
}

// J: the hook order and panic path are unit-tested in `runtime`; this checks the public
// surface compiles with borrowing closures.
#[test]
fn suspend_hooks_borrow_local_state() {
    let mut paused = false;
    let hooks = SuspendHooks::new()
        .before(|| paused = true)
        .hide_cursor(true);
    assert!(format!("{hooks:?}").contains("hide_cursor: true"));
    drop(hooks);
    assert!(!paused);
    let _: fn(&RunOptions, SuspendHooks<'_>, fn() -> u8) -> u8 = suspend_terminal_with;
}

// K
#[test]
fn snapshot_formats_run_over_any_buffer() {
    let mut d = Driver::new(Grid::default(), Theme::default(), 8, 3);
    let b = frame(&mut d);
    let theme = Theme::default();
    assert_eq!(plain_text(&b), PlainText.format(&b, &theme));
    let roles = role_layers(&b, &theme);
    assert_eq!(roles, RoleLayers.format(&b, &theme));
    assert!(
        roles.starts_with(">cell 0\n cell 1\n cell 2\n--- styles"),
        "{roles}"
    );
    assert_buffer_snapshot("runtime_366_grid", &b, &theme, &PlainText);
}

#[test]
#[should_panic(expected = "invalid name")]
fn buffer_snapshot_rejects_path_names() {
    let b = Buffer::empty(Rect::new(0, 0, 1, 1));
    assert_buffer_snapshot("../x", &b, &Theme::default(), &PlainText);
}
