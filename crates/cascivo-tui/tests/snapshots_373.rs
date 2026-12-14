//! Buffer snapshot fixes (issue #373): a screen ending in `\n` matches the file it wrote.
use cascivo_tui::Theme;
use cascivo_tui::testing::{PlainText, assert_buffer_snapshot_at};
use ratatui::buffer::Buffer;
use ratatui::layout::Rect;
use ratatui::style::Style;

#[test]
fn trailing_newline_screen_matches_its_own_file() {
    let dir = std::env::temp_dir().join(format!("cascivo-tui-373-{}", std::process::id()));
    let path = dir.join("t.screen");
    let _ = std::fs::remove_dir_all(&dir);
    let mut b = Buffer::empty(Rect::new(0, 0, 6, 3));
    b.set_string(0, 0, "hi", Style::new());
    let fmt = PlainText::keep_blank_rows();
    assert_buffer_snapshot_at(&path, &b, &Theme::default(), &fmt); // writes
    assert_buffer_snapshot_at(&path, &b, &Theme::default(), &fmt); // must pass
    // An editor's single trailing newline on top still matches.
    let text = std::fs::read_to_string(&path).unwrap();
    std::fs::write(&path, format!("{text}\n")).unwrap();
    assert_buffer_snapshot_at(&path, &b, &Theme::default(), &fmt);
    let _ = std::fs::remove_dir_all(&dir);
}
