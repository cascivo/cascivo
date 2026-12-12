use std::cell::Cell;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent};
use ratatui::layout::{Direction, Rect};

use super::support::{plain, pressed};
use crate::layout::{self, RenderCx};
use crate::node::{Node, Widget};

struct ScrollView<M> {
    child: Node<M>,
    content_height: usize,
    offset: usize,
    follow: Option<usize>,
    on_scroll: Rc<dyn Fn(usize) -> M>,
    rows: Cell<usize>,
}

/// A viewport over `child`, which is laid out `content_height` rows tall (and as wide as the
/// view) and shown from row `offset`. The app owns `offset`; `on_scroll(new_offset)` is emitted
/// for `j`/`k`/`↓`/`↑` (one row), `PageUp`/`PageDown` (one viewport), `Home`/`End`, and is
/// clamped so the last row can reach the bottom. A view taller than the content shows the
/// top. Give the node an id to make it focusable.
///
/// The child is drawn off-screen and cropped, so it is purely visual: focusable nodes inside
/// it do not join the focus ring. Use [`diff_height`](super::diff_height) or a line count for
/// `content_height`.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::scroll_view;
///
/// let body: Node<usize> = col("", (0..10).map(|i| text(format!("line {i}")).into()).collect::<Vec<_>>());
/// let n = scroll_view(body, 10, 4, |o| o).id("v");
/// assert_eq!(render_to_string(&n, 8, 2).unwrap(), "line 4\nline 5");
/// ```
pub fn scroll_view<M: 'static>(
    child: Node<M>,
    content_height: usize,
    offset: usize,
    on_scroll: impl Fn(usize) -> M + 'static,
) -> Node<M> {
    Node::leaf(
        "grow",
        ScrollView {
            child,
            content_height,
            offset,
            follow: None,
            on_scroll: Rc::new(on_scroll),
            rows: Cell::new(1),
        },
    )
}

/// Like [`scroll_view`], but also keeps content row `line` (a cursor, a search hit) in view:
/// when it lies outside the window starting at `offset`, the window moves the least needed to
/// show it. Scrolling keys then start from that adjusted window, so `on_scroll` receives the
/// offset the user actually sees.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::scroll_view_following;
///
/// let body: Node<usize> = col("", (0..10).map(|i| text(format!("line {i}")).into()).collect::<Vec<_>>());
/// let n = scroll_view_following(body, 10, 0, 6, |o| o).id("v");
/// assert_eq!(render_to_string(&n, 8, 3).unwrap(), "line 4\nline 5\nline 6");
/// ```
pub fn scroll_view_following<M: 'static>(
    child: Node<M>,
    content_height: usize,
    offset: usize,
    line: usize,
    on_scroll: impl Fn(usize) -> M + 'static,
) -> Node<M> {
    Node::leaf(
        "grow",
        ScrollView {
            child,
            content_height,
            offset,
            follow: Some(line),
            on_scroll: Rc::new(on_scroll),
            rows: Cell::new(1),
        },
    )
}

impl<M> ScrollView<M> {
    fn max_offset(&self, view: usize) -> usize {
        self.content_height.saturating_sub(view)
    }

    /// The first visible row: `offset`, moved to include the followed line, clamped.
    fn effective(&self, view: usize) -> usize {
        let mut off = self.offset;
        if let Some(l) = self.follow {
            let l = l.min(self.content_height.saturating_sub(1));
            if l < off {
                off = l;
            } else if l >= off + view.max(1) {
                off = l + 1 - view.max(1);
            }
        }
        off.min(self.max_offset(view))
    }
}

impl<M> Widget<M> for ScrollView<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let view = usize::from(area.height);
        self.rows.set(view);
        let off = self.effective(view);
        let h = u16::try_from(self.content_height.max(view)).unwrap_or(u16::MAX);
        let tmp_area = Rect::new(0, 0, area.width, h);
        let mut tmp = Buffer::empty(tmp_area);
        tmp.set_style(tmp_area, cx.style());
        // A bad class in the child is already reported by the frame-level validation.
        if layout::render(&self.child, tmp_area, &mut tmp, cx.theme, None).is_err() {
            return;
        }
        for dy in 0..area.height {
            let sy = u16::try_from(off + usize::from(dy)).unwrap_or(u16::MAX);
            if sy >= h {
                break;
            }
            for dx in 0..area.width {
                buf[(area.x + dx, area.y + dy)] = tmp[(dx, sy)].clone();
            }
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => u16::try_from(self.content_height).unwrap_or(u16::MAX),
            Direction::Horizontal => 0,
        }
    }

    fn focusable(&self) -> bool {
        true
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        if !pressed(key) || !plain(key) {
            return None;
        }
        let view = self.rows.get().max(1);
        let max = self.max_offset(view);
        let cur = self.effective(view);
        let to = match key.code {
            KeyCode::Char('j') | KeyCode::Down => (cur + 1).min(max),
            KeyCode::Char('k') | KeyCode::Up => cur.saturating_sub(1),
            KeyCode::PageDown => (cur + view).min(max),
            KeyCode::PageUp => cur.saturating_sub(view),
            KeyCode::Home => 0,
            KeyCode::End => max,
            _ => return None,
        };
        Some((self.on_scroll)(to))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::node::{col, text};
    use crate::testing::render_to_string;
    use ratatui::crossterm::event::{KeyEventKind, KeyModifiers};

    fn body() -> Node<usize> {
        col(
            "",
            (0..10)
                .map(|i| text(format!("line {i}")).into())
                .collect::<Vec<_>>(),
        )
    }

    fn key(code: KeyCode) -> KeyEvent {
        KeyEvent::new_with_kind(code, KeyModifiers::NONE, KeyEventKind::Press)
    }

    #[test]
    fn crops_at_offset_and_clamps() {
        let n = scroll_view(body(), 10, 99, |o| o).id("v");
        assert_eq!(
            render_to_string(&n, 8, 3).unwrap(),
            "line 7\nline 8\nline 9"
        );
        let n = scroll_view(body(), 10, 0, |o| o).id("v");
        assert_eq!(render_to_string(&n, 8, 2).unwrap(), "line 0\nline 1");
    }

    #[test]
    fn short_content_shows_top() {
        let n = scroll_view(body(), 10, 3, |o| o).id("v");
        assert_eq!(
            render_to_string(&n, 8, 12).unwrap().lines().next(),
            Some("line 0")
        );
    }

    #[test]
    fn keys_scroll_and_clamp() {
        let n = scroll_view(body(), 10, 2, |o| o).id("v");
        render_to_string(&n, 8, 4).unwrap();
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(3));
        assert_eq!(n.on_key(&key(KeyCode::Up)), Some(1));
        assert_eq!(n.on_key(&key(KeyCode::PageDown)), Some(6));
        assert_eq!(n.on_key(&key(KeyCode::End)), Some(6));
        assert_eq!(n.on_key(&key(KeyCode::Home)), Some(0));
        assert_eq!(n.on_key(&key(KeyCode::Char('x'))), None);
    }

    #[test]
    fn keeps_child_styles() {
        let child: Node<usize> = col("", [text("hi").class("text-danger").into()]);
        let n = scroll_view(child, 1, 0, |o| o);
        let area = Rect::new(0, 0, 4, 1);
        let mut buf = Buffer::empty(area);
        let t = crate::theme::Theme::default();
        layout::render(&n, area, &mut buf, &t, None).unwrap();
        assert_eq!(buf[(0, 0)].fg, t.color(crate::class::Role::Danger));
    }
}
