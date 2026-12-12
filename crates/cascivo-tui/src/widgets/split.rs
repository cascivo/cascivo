use ratatui::buffer::Buffer;
use ratatui::layout::{Direction, Rect};

use super::vlist::VList;
use crate::class::Role;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, col, row};

struct Divider {
    vertical: bool,
}

impl<M> Widget<M> for Divider {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let st = cx.style().fg(cx.theme.color(Role::Border));
        let (sym, w, h) = if self.vertical {
            ("│", 1, area.height)
        } else {
            ("─", area.width, 1)
        };
        for dy in 0..h {
            for dx in 0..w {
                buf[(area.x + dx, area.y + dy)]
                    .set_symbol(sym)
                    .set_style(st);
            }
        }
    }

    fn intrinsic(&self, _axis: Direction) -> u16 {
        1
    }
}

fn weight(n: u16) -> String {
    format!("grow-{}", n.clamp(1, 16))
}

/// Two panes side by side, `first` | `second`, sharing the width in the ratio `weights`
/// (`(1, 2)` gives the second pane twice the width) with a one-cell divider between. Weights
/// are clamped to 1..=16. Panes are plain nodes: give them `border`, `p-1`, scroll views, lists.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::hsplit;
///
/// let n: Node = hsplit(text("left").into(), text("right").into(), (1, 1));
/// assert_eq!(render_to_string(&n, 11, 1).unwrap(), "left │right");
/// ```
pub fn hsplit<M: 'static>(first: Node<M>, second: Node<M>, weights: (u16, u16)) -> Node<M> {
    row(
        "grow",
        vec![
            first.class(&format!("{} min-w-0", weight(weights.0))),
            Node::leaf("w-1 shrink-0", Divider { vertical: true }),
            second.class(&format!("{} min-w-0", weight(weights.1))),
        ],
    )
}

/// Two panes stacked, `first` over `second`, in the ratio `weights`, with a one-cell divider.
/// See [`hsplit`].
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::vsplit;
///
/// let n: Node = vsplit(text("top").into(), text("bot").into(), (1, 1));
/// assert_eq!(render_to_string(&n, 5, 3).unwrap(), "top\n─────\nbot");
/// ```
pub fn vsplit<M: 'static>(first: Node<M>, second: Node<M>, weights: (u16, u16)) -> Node<M> {
    col(
        "grow",
        vec![
            first.class(&format!("{} min-h-0", weight(weights.0))),
            Node::leaf("h-1 shrink-0", Divider { vertical: false }),
            second.class(&format!("{} min-h-0", weight(weights.1))),
        ],
    )
}

/// A list on one side and the detail of its selected row on the other.
///
/// The list is a [`vlist`](super::vlist) / [`vtable`](super::vtable), so it already keeps the
/// selected row in view (pass a [`Scroll`](super::Scroll) to keep the window between frames);
/// the app builds `detail` from its own selection. Side by side by default (list 1 : detail 2);
/// [`stacked`](ListDetail::stacked) puts the detail below. Pick `stacked` from the frame
/// width yourself on narrow terminals.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{list_detail, vlist};
///
/// let l = vlist(3, 1, |i| i, |i| vec![format!("f{i}").into()]);
/// let n: Node<usize> = list_detail(l, text("details of f1").into()).id("files");
/// let s = render_to_string(&n, 20, 3).unwrap();
/// assert!(s.lines().nth(1).unwrap().starts_with("› f1"), "{s}");
/// assert!(s.contains("details of f1"));
/// ```
pub fn list_detail<M: 'static>(list: VList<M>, detail: Node<M>) -> ListDetail<M> {
    ListDetail {
        list,
        detail,
        weights: (1, 2),
        stacked: false,
    }
}

/// A list-plus-detail container under construction; see [`list_detail`].
pub struct ListDetail<M> {
    list: VList<M>,
    detail: Node<M>,
    weights: (u16, u16),
    stacked: bool,
}

impl<M: 'static> ListDetail<M> {
    /// The list : detail size ratio.
    #[must_use]
    pub fn weights(mut self, list: u16, detail: u16) -> Self {
        self.weights = (list, detail);
        self
    }

    /// Detail below the list instead of beside it.
    #[must_use]
    pub fn stacked(mut self) -> Self {
        self.stacked = true;
        self
    }

    /// Builds the container; the list gets focus id `id`.
    pub fn id(self, id: &str) -> Node<M> {
        let list = self.list.id(id);
        if self.stacked {
            vsplit(list, self.detail, self.weights)
        } else {
            hsplit(list, self.detail, self.weights)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::node::text;
    use crate::testing::render_to_string;

    #[test]
    fn ratio_shares_width() {
        // 13 cells - 1 divider = 12 → 4 | 8.
        let n: Node = hsplit(
            text("a").class("bg-surface").into(),
            text("b").into(),
            (1, 2),
        );
        let s = render_to_string(&n, 13, 1).unwrap();
        assert_eq!(s.find('│'), Some("a   ".len()), "{s:?}");
    }

    #[test]
    fn vertical_ratio() {
        let n: Node = vsplit(text("a").into(), text("b").into(), (1, 3));
        // 9 rows - 1 divider = 8 → 2 | 6.
        let s = render_to_string(&n, 3, 9).unwrap();
        let rows: Vec<_> = s.lines().collect();
        assert_eq!(rows[2], "───");
        assert_eq!(rows[3], "b");
    }

    #[test]
    fn list_detail_follows_selection() {
        let l = super::super::vlist(50, 40, |i| i, |i| vec![format!("f{i}").into()]);
        let n: Node<usize> = list_detail(l, text("D").into()).stacked().id("l");
        let s = render_to_string(&n, 10, 9).unwrap();
        assert!(s.contains("› f40"), "{s}");
        assert!(s.contains("\nD"), "{s}");
    }
}
