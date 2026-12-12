use ratatui::buffer::Buffer;
use ratatui::layout::{Direction, Rect};

use super::keyhints::fit_hints;
use super::runs::{Run, draw_runs, runs_width};
use crate::class::Role;
use crate::keys::Hint;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width};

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

/// The default look of [`statusline`]: raised surface with one cell of padding.
const RAISED: &str = "bg-surface2 px-1";

enum Left {
    Runs(Vec<Run>),
    Hints(Vec<Hint>),
}

impl Left {
    fn width(&self) -> usize {
        match self {
            Self::Runs(r) => runs_width(r),
            Self::Hints(h) => str_width(&fit_hints(h, usize::MAX)),
        }
    }
}

struct Line {
    left: Left,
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
    statusline_class(RAISED, left, segs)
}

/// [`statusline`] with your own classes instead of `bg-surface2 px-1` (the row is always one
/// high). An empty class is a plain footer on the screen background.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Seg, statusline_class};
///
/// let n: Node = statusline_class("", "main", vec![Seg::new("utf-8")]);
/// assert_eq!(render_to_string(&n, 16, 1).unwrap(), "main       utf-8");
/// ```
pub fn statusline_class<M>(class: &str, left: impl Into<String>, segs: Vec<Seg>) -> Node<M> {
    line(class, Left::Runs(vec![Run::new(left)]), segs)
}

/// Like [`statusline`] with key hints on the left: they fit the width the segments leave,
/// dropping whole hints from the end as [`fit_hints`] does (pinned ones last). The segments
/// drop first only while the hints would otherwise keep less than 12 cells.
///
/// ```
/// use cascivo_tui::keys::Hint;
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Seg, statusline_hints};
///
/// let hints = vec![Hint::new("q", "quit"), Hint::new("/", "find"), Hint::new("esc", "back")];
/// let n: Node = statusline_hints(hints, vec![Seg::new("Ln 3")]);
/// assert_eq!(render_to_string(&n, 27, 1).unwrap(), " q quit · / find      Ln 3");
/// assert_eq!(render_to_string(&n, 20, 1).unwrap(), " q quit        Ln 3");
/// ```
pub fn statusline_hints<M>(hints: Vec<Hint>, segs: Vec<Seg>) -> Node<M> {
    statusline_hints_class(RAISED, hints, segs)
}

/// [`statusline_hints`] with your own classes (see [`statusline_class`]).
pub fn statusline_hints_class<M>(class: &str, hints: Vec<Hint>, segs: Vec<Seg>) -> Node<M> {
    line(class, Left::Hints(hints), segs)
}

fn line<M>(class: &str, left: Left, segs: Vec<Seg>) -> Node<M> {
    Node::leaf(&format!("h-1 {class}"), Line { left, segs })
}

impl Line {
    /// Indices of the segments that fit in `width`, in original order.
    fn kept(&self, width: usize) -> Vec<usize> {
        let need = self.left.width().min(MIN_LEFT);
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
        match &self.left {
            Left::Runs(r) => {
                draw_runs(buf, area.x, area.y, r, left_w, base, cx.theme);
            }
            Left::Hints(h) => {
                buf.set_stringn(area.x, area.y, fit_hints(h, left_w), left_w, base);
            }
        }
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

    #[test]
    fn plain_class_drops_surface_and_padding() {
        let n: Node = statusline_class("", "ab", vec![Seg::new("cd")]);
        assert_eq!(render_to_string(&n, 8, 1).unwrap(), "ab    cd");
        let mut buf = Buffer::empty(Rect::new(0, 0, 8, 1));
        let t = crate::theme::Theme::default();
        crate::layout::render(&n, buf.area, &mut buf, &t, None).unwrap();
        let raised: Node = statusline("ab", vec![]);
        let mut b2 = Buffer::empty(Rect::new(0, 0, 8, 1));
        crate::layout::render(&raised, b2.area, &mut b2, &t, None).unwrap();
        assert_ne!(buf[(7, 0)].bg, b2[(7, 0)].bg);
    }

    fn hints() -> Vec<Hint> {
        vec![
            Hint::new("q", "quit"),
            Hint::new("/", "find"),
            Hint::new("esc", "back").pinned(),
        ]
    }

    #[test]
    fn hints_fit_the_width_the_segments_leave() {
        let n: Node = statusline_hints(hints(), vec![Seg::new("Ln 3")]);
        // 2 pad + 4 seg + 2 gap leave 17 of 25 for hints; the full line needs 24.
        assert_eq!(
            render_to_string(&n, 25, 1).unwrap(),
            " q quit · esc back  Ln 3"
        );
        assert_eq!(
            render_to_string(&n, 40, 1).unwrap(),
            " q quit · / find · esc back        Ln 3"
        );
    }

    #[test]
    fn hints_class_override() {
        let n: Node = statusline_hints_class("", hints(), vec![]);
        assert_eq!(
            render_to_string(&n, 40, 1).unwrap(),
            "q quit · / find · esc back"
        );
    }
}
