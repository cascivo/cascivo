use ratatui::buffer::Buffer;
use ratatui::layout::{Direction, Rect};

use super::runs::{Run, draw_runs, runs_width};
use crate::class::Role;
use crate::layout::RenderCx;
use crate::node::{Node, Widget};

/// Cells of the left text that are kept before right segments start being dropped.
const MIN_LEFT: usize = 12;

/// One right-aligned piece of a [`statusline`].
#[derive(Debug, Clone)]
pub struct Seg {
    runs: Vec<Run>,
    priority: u8,
}

impl Seg {
    /// A segment of plain text with priority 0 (dropped first).
    pub fn new(text: impl Into<String>) -> Self {
        Self {
            runs: vec![Run::new(text)],
            priority: 0,
        }
    }

    /// A segment of mixed-style runs.
    pub fn runs(runs: Vec<Run>) -> Self {
        Self { runs, priority: 0 }
    }

    /// Higher stays longer when the bar is too narrow. Ties drop the rightmost first.
    #[must_use]
    pub fn priority(mut self, p: u8) -> Self {
        self.priority = p;
        self
    }

    /// Colours the whole segment.
    #[must_use]
    pub fn fg(mut self, role: Role) -> Self {
        self.runs = self
            .runs
            .into_iter()
            .map(|r| if r.has_fg() { r } else { r.fg(role) })
            .collect();
        self
    }
}

struct Line {
    left: Vec<Run>,
    segs: Vec<Seg>,
}

/// A one-row bar on the raised surface: `left` text, then right-aligned segments separated by
/// two spaces. When the row is too narrow, segments are dropped lowest priority first (a tie
/// drops the rightmost) until the left text keeps at least 12 cells or all of itself; the
/// left text then truncates.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Seg, statusline};
///
/// let n: Node = statusline(
///     "main",
///     vec![Seg::new("utf-8"), Seg::new("Ln 3").priority(2), Seg::new("rust").priority(1)],
/// );
/// let wide = render_to_string(&n, 30, 1).unwrap();
/// assert_eq!(wide, " main       utf-8  Ln 3  rust");
/// assert_eq!(render_to_string(&n, 22, 1).unwrap(), " main      Ln 3  rust");
/// ```
pub fn statusline<M>(left: impl Into<String>, segs: Vec<Seg>) -> Node<M> {
    Node::leaf(
        "h-1 bg-surface2 px-1",
        Line {
            left: vec![Run::new(left)],
            segs,
        },
    )
}

impl Line {
    /// Indices of the segments that fit in `width`, in original order.
    fn kept(&self, width: usize) -> Vec<usize> {
        let need = runs_width(&self.left).min(MIN_LEFT);
        let mut keep: Vec<usize> = (0..self.segs.len()).collect();
        let total =
            |k: &[usize]| -> usize { k.iter().map(|&i| runs_width(&self.segs[i].runs) + 2).sum() };
        while !keep.is_empty() && need + total(&keep) > width {
            // Lowest priority, rightmost on a tie.
            let drop = keep
                .iter()
                .enumerate()
                .min_by_key(|&(pos, &i)| (self.segs[i].priority, std::cmp::Reverse(pos)))
                .map_or(0, |(pos, _)| pos);
            keep.remove(drop);
        }
        keep
    }
}

impl<M> Widget<M> for Line {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let width = usize::from(area.width);
        let keep = self.kept(width);
        let right: usize = keep
            .iter()
            .map(|&i| runs_width(&self.segs[i].runs) + 2)
            .sum();
        let left_w = width.saturating_sub(right);
        draw_runs(buf, area.x, area.y, &self.left, left_w, base, cx.theme);
        let mut x = area.x + u16::try_from(width - right).unwrap_or(0);
        for &i in &keep {
            x += 2;
            let used = draw_runs(buf, x, area.y, &self.segs[i].runs, width, base, cx.theme);
            x += u16::try_from(used).unwrap_or(0);
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => 1,
            Direction::Horizontal => 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;

    fn bar(w: u16) -> String {
        let n: Node = statusline(
            "left text here",
            vec![
                Seg::new("aaa").priority(1),
                Seg::new("bbb").priority(3),
                Seg::new("ccc").priority(2),
            ],
        );
        render_to_string(&n, w, 1).unwrap()
    }

    #[test]
    fn all_fit() {
        assert_eq!(bar(40), " left text here           aaa  bbb  ccc");
    }

    #[test]
    fn drops_lowest_priority_first() {
        // left needs 12; each segment costs 5; 2 padding cells.
        assert_eq!(bar(26), " left text here  bbb  ccc");
        assert_eq!(bar(21), " left text here  bbb");
    }

    #[test]
    fn left_truncates_when_nothing_fits() {
        assert_eq!(bar(8), " left …");
    }

    #[test]
    fn tie_drops_rightmost() {
        let n: Node = statusline("l", vec![Seg::new("aa"), Seg::new("bb")]);
        // need 1 + 4 + 4 = 9 > 8 → one dropped: the right one.
        assert_eq!(render_to_string(&n, 10, 1).unwrap(), " l     aa");
    }

    #[test]
    fn segment_colour() {
        let n: Node = statusline("x", vec![Seg::new("err").fg(Role::Danger)]);
        let mut buf = Buffer::empty(Rect::new(0, 0, 12, 1));
        let t = crate::theme::Theme::default();
        crate::layout::render(&n, buf.area, &mut buf, &t, None).unwrap();
        assert_eq!(buf[(8, 0)].fg, t.color(Role::Danger));
    }
}
