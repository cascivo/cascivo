//! Runtime additions of issue #362 (widgets and runtime 7–18): click counts, pre-routing
//! hooks, hover control, `Cmd::Emit`, cursor shape, kitty state, stats, the draw hook, a custom
//! key resolver, key encodings and snapshot formats.
use std::sync::{Arc, Mutex};

use cascivo_tui::prelude::*;
use cascivo_tui::term::{CursorShape, DrawHook, DrawPhase};
use cascivo_tui::testing::{KeyEncoding, PlainText, RoleLayers};
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{
    KeyCode, KeyEvent, KeyEventKind, KeyModifiers, MouseButton, MouseEvent, MouseEventKind,
};
use ratatui::layout::Rect;

#[derive(Clone, Debug, PartialEq)]
enum Msg {
    Clicks(u8, Option<usize>),
    Key(&'static str),
    Intercepted(char, Option<String>),
    Raw(MouseEventKind, Option<String>),
    Resolved,
    Emit,
    Motion(bool),
}

#[derive(Default)]
struct Ap {
    log: Vec<Msg>,
    intercept: bool,
    raw: bool,
    resolve: bool,
}

struct Leaf(&'static str, Option<CursorShape>);
impl Widget<Msg> for Leaf {
    fn render(&self, a: Rect, b: &mut Buffer, cx: &RenderCx<'_>) {
        b.set_string(a.x, a.y, self.0, cx.style());
        if let Some(s) = self.1 {
            cx.set_cursor(a.x, a.y);
            cx.set_cursor_shape(s, true);
        }
    }
    fn focusable(&self) -> bool {
        true
    }
}

impl App for Ap {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        let cmd = match &m {
            Msg::Emit => Cmd::batch([Cmd::emit(b"\x1b]52;c;aGk=\x07".to_vec()), Cmd::emit("\x07")]),
            Msg::Motion(on) => Cmd::MouseMotion(*on),
            _ => Cmd::none(),
        };
        self.log.push(m);
        cmd
    }
    fn view(&self) -> Node<Msg> {
        col(
            "",
            [
                Node::leaf("h-1", Leaf("first", None)).id("a"),
                Node::leaf("h-1", Leaf("second", Some(CursorShape::Bar))).id("b"),
            ],
        )
    }
    fn keys(&self) -> Keymap<Msg> {
        Keymap::new()
            .bind("x", "x", Msg::Key("x"))
            .bind("tab", "tab", Msg::Key("tab"))
            .bind("ctrl+i", "ctrl+i", Msg::Key("ctrl+i"))
            .bind("e", "emit", Msg::Emit)
            .bind("h", "hover off", Msg::Motion(false))
            .bind("shift+h", "hover on", Msg::Motion(true))
    }
    fn mouse(&self, ev: &Mouse, _: Option<&str>) -> Option<Msg> {
        ev.is_click().then_some(Msg::Clicks(ev.clicks, ev.item))
    }
    fn intercept_key(&self, key: &KeyEvent, focused: Option<&str>) -> Option<Msg> {
        match key.code {
            KeyCode::Char(c) if self.intercept => {
                Some(Msg::Intercepted(c, focused.map(str::to_owned)))
            }
            _ => None,
        }
    }
    fn raw_mouse(&self, ev: &MouseEvent, hit: Option<&str>) -> Option<Msg> {
        self.raw.then(|| Msg::Raw(ev.kind, hit.map(str::to_owned)))
    }
    fn resolve_key(&self, key: &KeyEvent, r: &Route<'_, Msg>) -> Dispatch<Msg> {
        if self.resolve && key.code == KeyCode::Char('z') {
            return Dispatch::Msg(Msg::Resolved);
        }
        route(key, r)
    }
}

fn clicks(t: &TestApp<Ap>) -> Vec<u8> {
    t.app()
        .log
        .iter()
        .filter_map(|m| match m {
            Msg::Clicks(n, _) => Some(*n),
            _ => None,
        })
        .collect()
}

#[test]
fn clicks_count_up_to_three_on_the_same_target_then_restart() {
    let mut t = TestApp::new(Ap::default(), 20, 3);
    t.click(0, 0).click(1, 0).click(2, 0).click(0, 0);
    assert_eq!(clicks(&t), [1, 2, 3, 1]);
}

#[test]
fn clicks_reset_after_the_interval_or_on_another_target() {
    let mut t = TestApp::new(Ap::default(), 20, 3);
    t.click(0, 0).advance(600).click(0, 0);
    t.click(0, 1);
    t.advance(100).click(0, 1);
    assert_eq!(clicks(&t), [1, 1, 1, 2]);
}

#[test]
fn mouse_new_counts_a_press_as_one_click() {
    let down = Mouse::new(
        MouseEventKind::Down(MouseButton::Left),
        0,
        0,
        Rect::default(),
    );
    assert_eq!(down.clicks, 1);
    assert!(down.with_clicks(2).is_double_click());
    let moved = Mouse::new(MouseEventKind::Moved, 0, 0, Rect::default());
    assert_eq!(moved.clicks, 0);
}

#[test]
fn intercept_key_runs_before_widgets_and_keymaps() {
    let app = Ap {
        intercept: true,
        ..Ap::default()
    };
    let mut t = TestApp::new(app, 20, 3);
    t.press("x");
    assert_eq!(t.app().log, [Msg::Intercepted('x', Some("a".into()))]);
    // Non-char keys fall through to the normal route.
    assert_eq!(t.focused(), Some("a"));
}

#[test]
fn intercept_key_still_lets_ctrl_c_quit() {
    let app = Ap {
        intercept: true,
        ..Ap::default()
    };
    let mut t = TestApp::new(app, 20, 3);
    t.press("ctrl+c");
    assert!(t.is_quit());
    assert!(t.app().log.is_empty());
}

#[test]
fn raw_mouse_sees_the_full_event_before_bubbling() {
    let app = Ap {
        raw: true,
        ..Ap::default()
    };
    let mut t = TestApp::new(app, 20, 3);
    t.wheel(0, 1, 1).click(0, 0);
    assert_eq!(
        t.app().log,
        [
            Msg::Raw(MouseEventKind::ScrollDown, Some("b".into())),
            Msg::Raw(MouseEventKind::Down(MouseButton::Left), Some("a".into())),
            Msg::Raw(MouseEventKind::Up(MouseButton::Left), Some("a".into())),
        ]
    );
    // Click-to-focus still happened.
    assert_eq!(t.focused(), Some("a"));
}

#[test]
fn resolve_key_replaces_the_route() {
    let app = Ap {
        resolve: true,
        ..Ap::default()
    };
    let mut t = TestApp::new(app, 20, 3);
    t.press("z").press("x");
    assert_eq!(t.app().log, [Msg::Resolved, Msg::Key("x")]);
}

#[test]
fn mouse_motion_off_ignores_moves() {
    let mut t = TestApp::new(Ap::default(), 20, 3);
    t.press("h");
    assert_eq!(t.runtime().mouse_motion(), Some(false));
    t.hover(0, 0);
    assert_eq!(t.runtime().hovered(), None);
    t.press("shift+h").hover(0, 0);
    assert_eq!(t.runtime().hovered(), Some("a"));
}

#[test]
fn emit_bytes_are_queued_in_order() {
    let mut t = TestApp::new(Ap::default(), 20, 3);
    assert!(t.take_emitted().is_empty());
    t.press("e");
    assert_eq!(
        t.take_emitted(),
        [b"\x1b]52;c;aGk=\x07".to_vec(), b"\x07".to_vec()]
    );
    assert!(t.take_emitted().is_empty());
}

#[test]
fn cursor_shape_follows_the_last_request() {
    let t = TestApp::new(Ap::default(), 20, 3);
    assert_eq!(t.runtime().cursor_shape(), Some((CursorShape::Bar, true)));
    let n: Node<()> = col("", [text("x").into()]);
    let area = Rect::new(0, 0, 4, 1);
    let out = render(&n, area, &mut Buffer::empty(area), &Theme::default(), None).unwrap();
    assert_eq!(out.cursor_shape, None);
}

#[test]
fn kitty_reflects_the_key_encoding() {
    let t = TestApp::new(Ap::default(), 20, 3);
    assert!(!t.runtime().kitty());
    let t = TestApp::new(Ap::default(), 20, 3).keyboard(KeyEncoding::Kitty);
    assert!(t.runtime().kitty());
    let t = TestApp::new(Ap::default(), 20, 3).keyboard(KeyEncoding::Legacy);
    assert!(!t.runtime().kitty());
}

#[test]
fn legacy_delivery_folds_ctrl_i_into_tab() {
    let mut kitty = TestApp::new(Ap::default(), 20, 3).keyboard(KeyEncoding::Kitty);
    kitty.press("ctrl+i");
    assert_eq!(kitty.app().log, [Msg::Key("ctrl+i")]);
    let mut legacy = TestApp::new(Ap::default(), 20, 3).keyboard(KeyEncoding::Legacy);
    legacy.press("ctrl+i");
    assert_eq!(legacy.app().log, [Msg::Key("tab")]);
}

#[test]
fn legacy_encoding_table() {
    let k = |c, m| KeyEvent::new(c, m);
    let (ctrl, shift, none) = (
        KeyModifiers::CONTROL,
        KeyModifiers::SHIFT,
        KeyModifiers::NONE,
    );
    let l = KeyEncoding::Legacy;
    let ch = KeyCode::Char;
    assert_eq!(l.encode(k(ch('m'), ctrl)), k(KeyCode::Enter, none));
    assert_eq!(l.encode(k(ch('['), ctrl)), k(KeyCode::Esc, none));
    assert_eq!(l.encode(k(ch('2'), ctrl)), k(ch(' '), ctrl));
    assert_eq!(l.encode(k(KeyCode::Backspace, ctrl)), k(ch('h'), ctrl));
    assert_eq!(l.encode(k(ch('K'), ctrl | shift)), k(ch('k'), ctrl));
    assert_eq!(l.encode(k(KeyCode::Enter, shift)), k(KeyCode::Enter, none));
    assert_eq!(l.encode(k(KeyCode::Tab, ctrl)), k(KeyCode::Tab, none));
    assert_eq!(l.encode(k(ch('a'), none)), k(ch('a'), none));
    assert_eq!(l.encode(k(KeyCode::F(5), shift)), k(KeyCode::F(5), shift));
}

#[test]
fn key_event_delivers_raw_kinds() {
    let mut t = TestApp::new(Ap::default(), 20, 3);
    let mut release = KeyEvent::new(KeyCode::Char('x'), KeyModifiers::NONE);
    release.kind = KeyEventKind::Release;
    t.key_event(release);
    assert!(t.app().log.is_empty());
    t.key_event(KeyEvent::new(KeyCode::Char('x'), KeyModifiers::NONE));
    assert_eq!(t.app().log, [Msg::Key("x")]);
}

#[test]
fn stats_count_draws_events_and_wakes() {
    let mut t = TestApp::new(Ap::default(), 20, 3);
    let base = t.runtime().stats();
    assert!(base.draws >= 1);
    t.press("x");
    let s = t.runtime().stats();
    assert_eq!(s.events, base.events + 1);
    assert!(s.draws > base.draws);
    assert!(s.last_latency.is_some());
    assert!(s.total_draw >= s.last_draw && s.max_draw >= s.last_draw);
    t.send(Msg::Key("w"));
    assert_eq!(t.runtime().stats().wakes, s.wakes + 1);
}

#[test]
fn draw_hook_brackets_every_draw() {
    let seen = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&seen);
    let mut rt = Runtime::new(Ap::default(), Theme::default(), 20, 3);
    rt.set_draw_hook(Some(DrawHook::new(move |p| {
        sink.lock().unwrap().push(matches!(p, DrawPhase::Begin));
    })));
    let area = Rect::new(0, 0, 20, 3);
    rt.draw(area, &mut Buffer::empty(area)).unwrap();
    rt.draw(area, &mut Buffer::empty(area)).unwrap();
    assert_eq!(*seen.lock().unwrap(), [true, false, true, false]);
}

#[test]
fn run_options_defaults_keep_the_old_behaviour() {
    let o = RunOptions::default();
    assert_eq!(o.hover, None);
    assert!(!o.sync_updates);
    assert_eq!(o.min_frame, None);
    assert!(o.panic_hook.is_none() && o.draw_hook.is_none());
}

#[test]
fn snapshot_formats_are_pluggable() {
    let mut t = TestApp::new(Ap::default(), 10, 2);
    assert_eq!(t.snapshot(&PlainText).unwrap(), t.render().unwrap());
    let roles = t.snapshot(&RoleLayers).unwrap();
    assert!(roles.starts_with("first\nsecond\n--- styles\n"), "{roles}");
    assert!(roles.contains("0: 0..10 fg="), "{roles}");
    let upper = |b: &Buffer, _: &Theme| format!("{}x{}", b.area.width, b.area.height);
    assert_eq!(t.snapshot(&upper).unwrap(), "10x2");
    t.assert_snapshot_as("runtime_362_roles", &RoleLayers);
}
