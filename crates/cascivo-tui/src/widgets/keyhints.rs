use ratatui::buffer::Buffer;
use ratatui::layout::{Direction, Rect};

use crate::keys::{Hint, Keymap};
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width, truncate};

pub(super) const SEP: &str = " · ";

fn hint_text(h: &Hint) -> String {
    if h.label.is_empty() {
        h.key.clone()
    } else {
        format!("{} {}", h.key, h.label)
    }
}

/// Joins `key label` hints with ` · ` into one line that fits `width` cells.
///
/// Hints are in priority order. While the line is too wide, whole hints are dropped from the
/// end, so the most important ones survive; [pinned](Hint::pinned) hints are never dropped
/// and keep their relative order. Only when even the pinned ones do not fit is the line cut
/// with `…`. Widths are display widths, so wide characters count as two cells.
///
/// ```
/// use cascivo_tui::keys::Hint;
/// use cascivo_tui::widgets::fit_hints;
///
/// let hints = [
///     Hint::new("q", "quit"),
///     Hint::new("/", "search"),
///     Hint::new("esc", "back").pinned(),
/// ];
/// assert_eq!(fit_hints(&hints, 40), "q quit · / search · esc back");
/// assert_eq!(fit_hints(&hints, 20), "q quit · esc back");
/// assert_eq!(fit_hints(&hints, 8), "esc back");
/// assert_eq!(fit_hints(&hints, 5), "esc …");
/// ```
pub fn fit_hints(hints: &[Hint], width: usize) -> String {
    fit_hints_sep(hints, width, SEP)
}

/// [`fit_hints`] with your own separator between hints instead of ` · `.
///
/// ```
/// use cascivo_tui::keys::Hint;
/// use cascivo_tui::widgets::fit_hints_sep;
///
/// let hints = vec![Hint::new("q", "quit"), Hint::new("esc", "back")];
/// assert_eq!(fit_hints_sep(&hints, 40, "  "), "q quit  esc back");
/// ```
pub fn fit_hints_sep(hints: &[Hint], width: usize, sep: &str) -> String {
    let mut keep: Vec<(String, bool)> = hints.iter().map(|h| (hint_text(h), h.pinned)).collect();
    let joined = |keep: &[(String, bool)]| {
        keep.iter()
            .map(|(t, _)| t.as_str())
            .collect::<Vec<_>>()
            .join(sep)
    };
    let mut line = joined(&keep);
    while str_width(&line) > width {
        let Some(i) = keep.iter().rposition(|(_, pinned)| !pinned) else {
            return truncate(&line, width);
        };
        keep.remove(i);
        line = joined(&keep);
    }
    line
}

struct HintBar(Vec<Hint>);

impl<M> Widget<M> for HintBar {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let line = fit_hints(&self.0, usize::from(area.width));
        buf.set_stringn(area.x, area.y, line, usize::from(area.width), cx.style());
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => 1,
            Direction::Horizontal => {
                let line = fit_hints(&self.0, usize::MAX);
                u16::try_from(str_width(&line)).unwrap_or(u16::MAX)
            }
        }
    }
}

/// A one-line hint bar from app-built hints: `q quit · / search`.
///
/// Like [`keyhints`] but without the automatic `tab focus`. It fits the width it is given at
/// render time: see [`fit_hints`] for what is dropped first.
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// let n: Node = hint_bar(vec![Hint::new("q", "quit"), Hint::new("/", "search")]);
/// assert_eq!(render_to_string(&n, 40, 1).unwrap(), "q quit · / search");
/// assert_eq!(render_to_string(&n, 10, 1).unwrap(), "q quit");
/// ```
pub fn hint_bar<M: 'static>(hints: Vec<Hint>) -> Node<M> {
    Node::leaf("text-muted", HintBar(hints))
}

/// A one-line hint bar from the app keymap: `q quit · tab focus`.
///
/// Lists bindings made with [`Keymap::bind`] in bind order (ambient ones are skipped) and
/// ends with `tab focus`. When the line is too narrow it drops hints from the end (`tab
/// focus` first) but keeps those marked with [`Keymap::pin`]; see [`fit_hints`].
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// let km = Keymap::new().bind("q", "quit", 1).ambient("ctrl+c", 2);
/// let n: Node<i32> = keyhints(&km);
/// assert_eq!(render_to_string(&n, 40, 1).unwrap(), "q quit · tab focus");
/// ```
pub fn keyhints<M: 'static>(keys: &Keymap<M>) -> Node<M> {
    let mut hints = keys.hint_items();
    hints.push(Hint::new("tab", "focus"));
    hint_bar(hints)
}
