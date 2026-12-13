//! Issue #370 W5/W6: nav keys on an empty list, and buffer snapshots in an app's own layout.
use cascivo_tui::Theme;
use cascivo_tui::testing::{PlainText, SnapshotFormat, assert_buffer_snapshot_at};
use cascivo_tui::widgets::NavKeys;
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use ratatui::layout::Rect;
use ratatui::style::Style;

fn k(c: KeyCode) -> KeyEvent {
    KeyEvent::new(c, KeyModifiers::NONE)
}

#[test]
fn handles_answers_without_a_length() {
    let nav = NavKeys::default().page(true);
    for c in [
        KeyCode::Up,
        KeyCode::Down,
        KeyCode::Home,
        KeyCode::End,
        KeyCode::PageDown,
    ] {
        assert_eq!(nav.apply(&k(c), 0, 0, 5), None, "{c:?}");
        assert!(nav.handles(&k(c)), "{c:?}");
    }
    assert!(!nav.handles(&k(KeyCode::Enter)));
    assert!(!nav.handles(&k(KeyCode::Char('G'))), "jump is off");
    assert!(NavKeys::all().handles(&k(KeyCode::Char('G'))));
    assert!(!nav.handles(&KeyEvent::new(KeyCode::Down, KeyModifiers::CONTROL)));
    let mut release = k(KeyCode::Down);
    release.kind = KeyEventKind::Release;
    assert!(!nav.handles(&release));
    // The documented caller pattern: a nav key on an empty list selects row 0.
    let pick = |key: &KeyEvent, len: usize| {
        nav.apply(key, 0, len, 1)
            .or((len == 0 && nav.handles(key)).then_some(0))
    };
    assert_eq!(pick(&k(KeyCode::Down), 0), Some(0));
    assert_eq!(pick(&k(KeyCode::Char('x')), 0), None);
}

fn buf() -> Buffer {
    let mut b = Buffer::empty(Rect::new(0, 0, 6, 4));
    b.set_string(0, 1, "hi  ", Style::new());
    b
}

#[test]
fn plain_text_can_keep_blank_rows() {
    let t = Theme::default();
    assert_eq!(PlainText.format(&buf(), &t), "\nhi");
    let full = PlainText::keep_blank_rows();
    assert_eq!(full.format(&buf(), &t), "\nhi\n\n");
    assert_eq!(full.format(&buf(), &t).split('\n').count(), 4);
    assert_eq!(full.extension(), "txt");
}

fn tmp(name: &str) -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_TARGET_TMPDIR"))
        .join("lists_370")
        .join(name)
}

#[test]
fn snapshot_at_a_full_path() {
    let t = Theme::default();
    let path = tmp("nested/dir/screen.golden");
    let _ = std::fs::remove_file(&path);
    // Missing: written (directories included), exactly at the path given.
    assert_buffer_snapshot_at(&path, &buf(), &t, &PlainText::keep_blank_rows());
    assert_eq!(std::fs::read_to_string(&path).unwrap(), "\nhi\n\n");
    // Present and equal: passes, including with an editor's trailing newline.
    std::fs::write(&path, "\nhi\n\n\n").unwrap();
    assert_buffer_snapshot_at(&path, &buf(), &t, &PlainText::keep_blank_rows());
}

#[test]
#[should_panic(expected = "differs")]
fn snapshot_at_reports_a_difference() {
    let path = tmp("differs.txt");
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(&path, "something else").unwrap();
    assert_buffer_snapshot_at(&path, &buf(), &Theme::default(), &PlainText);
}

#[test]
#[should_panic(expected = "differs")]
fn kept_blank_rows_are_compared() {
    let path = tmp("rows.txt");
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    // One blank row too many (plus the editor newline).
    std::fs::write(&path, "\nhi\n\n\n\n").unwrap();
    assert_buffer_snapshot_at(
        &path,
        &buf(),
        &Theme::default(),
        &PlainText::keep_blank_rows(),
    );
}
