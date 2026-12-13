use ratatui::buffer::Buffer;
use ratatui::layout::{Direction, Rect};

use super::keyhints::{SEP, fit_hints_sep};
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
    pinned: bool,
    gap: Option<String>,
    group: Option<String>,
}

impl Seg {
    /// A segment of plain text with priority 0 (dropped first).
    pub fn new(text: impl Into<String>) -> Self {
        Self {
            runs: vec![Run::new(text)],
            priority: 0,
            pinned: false,
            gap: None,
            group: None,
        }
    }

    /// A segment of mixed-style runs.
    pub fn runs(runs: Vec<Run>) -> Self {
        Self {
            runs,
            priority: 0,
            pinned: false,
            gap: None,
            group: None,
        }
    }

    /// Never dropped for width, as [`Hint::pinned`] keeps a hint: the left text truncates
    /// instead, and a [`Statusline::max_segments`] cap does not remove it either.
    #[must_use]
    pub fn pinned(mut self) -> Self {
        self.pinned = true;
        self
    }

    /// Higher stays longer when the bar is too narrow. Ties drop the rightmost first.
    #[must_use]
    pub fn priority(mut self, p: u8) -> Self {
        self.priority = p;
        self
    }

    /// Drawn between the previous kept segment and this one instead of the
    /// [`Statusline::separator`]; ignored when this is the first segment shown.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{Seg, Statusline};
    ///
    /// let n: Node = Statusline::new("")
    ///     .segs(vec![Seg::new("5h 62%"), Seg::new("menu").gap_before("  "), Seg::new("quit")])
    ///     .separator(" · ")
    ///     .class("")
    ///     .into();
    /// assert_eq!(render_to_string(&n, 21, 1).unwrap(), "  5h 62%  menu · quit");
    /// ```
    #[must_use]
    pub fn gap_before(mut self, gap: impl Into<String>) -> Self {
        self.gap = Some(gap.into());
        self
    }

    /// Puts the segment in a named group that [`Statusline::max_group`] can cap.
    #[must_use]
    pub fn group(mut self, name: impl Into<String>) -> Self {
        self.group = Some(name.into());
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
    fn width(&self, hint_sep: &str) -> usize {
        match self {
            Self::Runs(r) => runs_width(r),
            Self::Hints(h) => str_width(&fit_hints_sep(h, usize::MAX, hint_sep)),
        }
    }
}

struct Line {
    left: Left,
    segs: Vec<Seg>,
    sep: String,
    hint_sep: String,
    lead: usize,
    max_segs: Option<usize>,
    group_caps: Vec<(String, usize)>,
}

/// The two spaces between segments when no [`Statusline::separator`] is set.
const GAP: &str = "  ";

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
    Statusline {
        class: class.to_string(),
        line: Line {
            left,
            segs,
            sep: GAP.to_string(),
            hint_sep: SEP.to_string(),
            lead: GAP.len(),
            max_segs: None,
            group_caps: Vec::new(),
        },
    }
    .into()
}

/// A [`statusline`] with options the plain functions do not take: a segment
/// [`separator`](Self::separator) and a [`max_segments`](Self::max_segments) cap. Converts into
/// a [`Node`] with `.into()`.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Seg, Statusline};
///
/// let n: Node = Statusline::new("main")
///     .segs(vec![Seg::new("utf-8"), Seg::new("Ln 3")])
///     .separator(" · ")
///     .into();
/// assert_eq!(render_to_string(&n, 24, 1).unwrap(), " main      utf-8 · Ln 3");
/// ```
pub struct Statusline {
    class: String,
    line: Line,
}

impl Statusline {
    /// Plain `left` text on the raised surface, no segments yet.
    pub fn new(left: impl Into<String>) -> Self {
        Self::with_left(Left::Runs(vec![Run::new(left)]))
    }

    /// Key hints on the left, as [`statusline_hints`].
    pub fn hints(hints: Vec<Hint>) -> Self {
        Self::with_left(Left::Hints(hints))
    }

    fn with_left(left: Left) -> Self {
        Self {
            class: RAISED.to_string(),
            line: Line {
                left,
                segs: Vec::new(),
                sep: GAP.to_string(),
                hint_sep: SEP.to_string(),
                lead: GAP.len(),
                max_segs: None,
                group_caps: Vec::new(),
            },
        }
    }

    /// The right-aligned segments.
    #[must_use]
    pub fn segs(mut self, segs: Vec<Seg>) -> Self {
        self.line.segs = segs;
        self
    }

    /// Your own classes instead of `bg-surface2 px-1` (see [`statusline_class`]).
    #[must_use]
    pub fn class(mut self, class: &str) -> Self {
        self.class = class.to_string();
        self
    }

    /// Drawn between two segments instead of two spaces, e.g. `" · "`. The gap between the
    /// left text and the first segment stays at least two spaces.
    #[must_use]
    pub fn separator(mut self, sep: impl Into<String>) -> Self {
        self.line.sep = sep.into();
        self
    }

    /// Drawn between left hints instead of ` · `, e.g. `"  "` for a left-aligned dialog
    /// footer. Only affects [`Statusline::hints`].
    ///
    /// ```
    /// use cascivo_tui::keys::Hint;
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::Statusline;
    ///
    /// let n: Node = Statusline::hints(vec![Hint::new("q", "quit"), Hint::new("esc", "back")])
    ///     .hint_separator("  ")
    ///     .class("")
    ///     .into();
    /// assert_eq!(render_to_string(&n, 20, 1).unwrap(), "q quit  esc back");
    /// ```
    #[must_use]
    pub fn hint_separator(mut self, sep: impl Into<String>) -> Self {
        self.line.hint_sep = sep.into();
        self
    }

    /// Minimum cells between the left text and the first shown segment (default 2), e.g. `1`
    /// when a footer cannot spare two.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{Seg, Statusline};
    ///
    /// let n: Node = Statusline::new("main")
    ///     .segs(vec![Seg::new("Ln 3")])
    ///     .lead_gap(1)
    ///     .class("")
    ///     .into();
    /// assert_eq!(render_to_string(&n, 9, 1).unwrap(), "main Ln 3");
    /// ```
    #[must_use]
    pub fn lead_gap(mut self, cells: usize) -> Self {
        self.line.lead = cells;
        self
    }

    /// The segments (with their separators) get at most `cells`; the left text gets the
    /// rest. Segments over the cap drop in priority order; [`pinned`](Seg::pinned) ones stay.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{Seg, Statusline};
    ///
    /// let n: Node = Statusline::new("main")
    ///     .segs(vec![Seg::new("utf-8"), Seg::new("Ln 3").priority(1)])
    ///     .max_segments(6)
    ///     .into();
    /// assert_eq!(render_to_string(&n, 30, 1).unwrap(), " main                    Ln 3");
    /// ```
    #[must_use]
    pub fn max_segments(mut self, cells: usize) -> Self {
        self.line.max_segs = Some(cells);
        self
    }

    /// Like [`max_segments`](Self::max_segments) for the segments in group `name` only
    /// ([`Seg::group`]): their widths plus the gaps between two of them that sit side by
    /// side get at most `cells`. Over the cap, the group's segments drop in priority order;
    /// [`pinned`](Seg::pinned) ones stay. Other segments are not affected.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{Seg, Statusline};
    ///
    /// let n: Node = Statusline::new("main")
    ///     .segs(vec![
    ///         Seg::new("a.rs").group("files"),
    ///         Seg::new("b.rs").group("files").priority(1),
    ///         Seg::new("Ln 3"),
    ///     ])
    ///     .max_group("files", 6)
    ///     .class("")
    ///     .into();
    /// assert_eq!(render_to_string(&n, 20, 1).unwrap(), "main      b.rs  Ln 3");
    /// ```
    #[must_use]
    pub fn max_group(mut self, name: impl Into<String>, cells: usize) -> Self {
        self.line.group_caps.push((name.into(), cells));
        self
    }
}

impl<M> From<Statusline> for Node<M> {
    fn from(s: Statusline) -> Self {
        Node::leaf(&format!("h-1 {}", s.class), s.line)
    }
}

impl Line {
    /// Cells the segments `keep` take on the right: the two-space lead, the segments and the
    /// separators between them.
    fn right_width(&self, keep: &[usize]) -> usize {
        if keep.is_empty() {
            return 0;
        }
        let segs: usize = keep.iter().map(|&i| runs_width(&self.segs[i].runs)).sum();
        let gaps: usize = keep[1..].iter().map(|&i| str_width(self.gap(i))).sum();
        self.lead + segs + gaps
    }

    /// The gap drawn before segment `i` when it is not the first one shown.
    fn gap(&self, i: usize) -> &str {
        self.segs[i].gap.as_deref().unwrap_or(&self.sep)
    }

    /// Cells group `name` takes among `keep`: its segments and the gaps between two of its
    /// segments that are next to each other.
    fn group_width(&self, keep: &[usize], name: &str) -> usize {
        let inside = |i: usize| self.segs[i].group.as_deref() == Some(name);
        let mut w = 0;
        for (n, &i) in keep.iter().enumerate() {
            if inside(i) {
                w += runs_width(&self.segs[i].runs);
                if n > 0 && inside(keep[n - 1]) {
                    w += str_width(self.gap(i));
                }
            }
        }
        w
    }

    /// Position in `keep` of the segment to drop next among those `pick` accepts: lowest
    /// priority, rightmost on a tie; pinned segments never drop.
    fn victim(&self, keep: &[usize], pick: impl Fn(usize) -> bool) -> Option<usize> {
        keep.iter()
            .enumerate()
            .filter(|&(_, &i)| !self.segs[i].pinned && pick(i))
            .min_by_key(|&(pos, &i)| (self.segs[i].priority, std::cmp::Reverse(pos)))
            .map(|(pos, _)| pos)
    }

    /// Indices of the segments that fit in `width`, in original order.
    fn kept(&self, width: usize) -> Vec<usize> {
        let need = self.left.width(&self.hint_sep).min(MIN_LEFT);
        let mut keep: Vec<usize> = (0..self.segs.len()).collect();
        let over = |k: &[usize]| {
            let r = self.right_width(k);
            // The cap counts the segments, not the two-space lead.
            need + r > width
                || self
                    .max_segs
                    .is_some_and(|m| r.saturating_sub(self.lead) > m)
        };
        // Group caps first: they only ever drop their own segments.
        for (name, cap) in &self.group_caps {
            while self.group_width(&keep, name) > *cap {
                let Some(drop) =
                    self.victim(&keep, |i| self.segs[i].group.as_deref() == Some(name))
                else {
                    break;
                };
                keep.remove(drop);
            }
        }
        while over(&keep) {
            let Some(drop) = self.victim(&keep, |_| true) else {
                break;
            };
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
        let right = self.right_width(&keep).min(width);
        let left_w = width.saturating_sub(right);
        match &self.left {
            Left::Runs(r) => {
                draw_runs(buf, area.x, area.y, r, left_w, base, cx.theme);
            }
            Left::Hints(h) => {
                buf.set_stringn(
                    area.x,
                    area.y,
                    fit_hints_sep(h, left_w, &self.hint_sep),
                    left_w,
                    base,
                );
            }
        }
        let mut x = area.x + u16::try_from(width - right).unwrap_or(0);
        let end = area.x + area.width;
        for (n, &i) in keep.iter().enumerate() {
            if n == 0 {
                x += u16::try_from(self.lead).unwrap_or(0);
            } else {
                let room = usize::from(end.saturating_sub(x));
                let gap = self.gap(i);
                buf.set_stringn(x, area.y, gap, room, base);
                x += u16::try_from(str_width(gap)).unwrap_or(0);
            }
            if x >= end {
                break;
            }
            let width = usize::from(end - x);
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
    fn lead_gap_and_hint_separator() {
        let n: Node = Statusline::new("left")
            .segs(vec![Seg::new("R")])
            .lead_gap(1)
            .class("")
            .into();
        assert_eq!(render_to_string(&n, 6, 1).unwrap(), "left R");
        // The smaller lead frees a cell for the left text in the tight case.
        let n: Node = Statusline::new("left text here")
            .segs(vec![Seg::new("R")])
            .lead_gap(0)
            .class("")
            .into();
        assert_eq!(render_to_string(&n, 15, 1).unwrap(), "left text hereR");
        let h = vec![Hint::new("q", "quit"), Hint::new("esc", "back")];
        let n: Node = Statusline::hints(h).hint_separator("  ").class("").into();
        assert_eq!(render_to_string(&n, 16, 1).unwrap(), "q quit  esc back");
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

    #[test]
    fn pinned_segment_survives_and_left_truncates() {
        let n: Node = statusline(
            "left text here",
            vec![Seg::new("aaa").priority(9), Seg::new("pin").pinned()],
        );
        // Unpinned: `pin` (priority 0) would drop first; pinned, `aaa` drops instead.
        assert_eq!(render_to_string(&n, 21, 1).unwrap(), " left text here  pin");
        // Nothing else to drop: the left text truncates.
        assert_eq!(render_to_string(&n, 10, 1).unwrap(), " le…  pin");
    }

    #[test]
    fn pinned_segment_wider_than_row_is_clipped() {
        let n: Node = statusline("l", vec![Seg::new("abcdefgh").pinned()]);
        assert_eq!(render_to_string(&n, 6, 1).unwrap(), "   a…");
    }

    #[test]
    fn separator_between_segments_only() {
        let n: Node = Statusline::new("x")
            .segs(vec![Seg::new("a"), Seg::new("b"), Seg::new("c")])
            .separator(" | ")
            .class("")
            .into();
        assert_eq!(render_to_string(&n, 14, 1).unwrap(), "x    a | b | c");
        // The separator counts toward the width: 1 + 2 + 3*1 + 2*3 = 12 > 11, `c` drops.
        assert_eq!(render_to_string(&n, 11, 1).unwrap(), "x     a | b");
    }

    #[test]
    fn segments_cap_drops_by_priority_but_keeps_pinned() {
        let segs = vec![
            Seg::new("aaa").priority(2),
            Seg::new("bbb").priority(1),
            Seg::new("ccc").pinned(),
        ];
        let n: Node = Statusline::new("left")
            .segs(segs.clone())
            .class("")
            .max_segments(8)
            .into();
        // aaa + 2 + ccc = 8 fits the cap; bbb (lowest unpinned) drops.
        assert_eq!(
            render_to_string(&n, 40, 1).unwrap().trim_end(),
            format!("left{}aaa  ccc", " ".repeat(28))
        );
        let n: Node = Statusline::new("left")
            .segs(segs)
            .class("")
            .max_segments(1)
            .into();
        assert!(render_to_string(&n, 40, 1).unwrap().ends_with("  ccc"));
    }

    #[test]
    fn hints_builder_matches_function() {
        let a: Node = statusline_hints(hints(), vec![Seg::new("Ln 3")]);
        let b: Node = Statusline::hints(hints())
            .segs(vec![Seg::new("Ln 3")])
            .into();
        assert_eq!(
            render_to_string(&a, 30, 1).unwrap(),
            render_to_string(&b, 30, 1).unwrap()
        );
    }

    #[test]
    fn gap_before_overrides_the_separator_for_one_segment() {
        let segs = vec![
            Seg::new("5h 62%"),
            Seg::new("menu").gap_before("  "),
            Seg::new("quit"),
        ];
        let n: Node = Statusline::new("x")
            .segs(segs.clone())
            .separator(" · ")
            .class("")
            .into();
        assert_eq!(
            render_to_string(&n, 22, 1).unwrap(),
            "x  5h 62%  menu · quit"
        );
        // The gap counts toward the width: 1 + 2 + 6 + 2 + 4 = 15 fits 15, `quit` drops.
        assert_eq!(render_to_string(&n, 15, 1).unwrap(), "x  5h 62%  menu");
        // When `5h 62%` drops, `menu` comes first and its gap is not drawn.
        let n: Node = Statusline::new("x")
            .segs(vec![
                Seg::new("5h 62%"),
                Seg::new("menu").gap_before(" | ").priority(1),
            ])
            .class("")
            .into();
        assert_eq!(render_to_string(&n, 8, 1).unwrap(), "x   menu");
    }

    #[test]
    fn group_cap_drops_only_its_group() {
        let segs = vec![
            Seg::new("aaa").group("g").priority(1),
            Seg::new("bbb").group("g").priority(2),
            Seg::new("zz"),
            Seg::new("ccc").group("g").pinned(),
        ];
        let n: Node = Statusline::new("l")
            .segs(segs.clone())
            .class("")
            .max_group("g", 8)
            .into();
        // Group: aaa + bbb + ccc (bbb and aaa adjacent: +2) is 11 > 8; aaa drops (lowest);
        // bbb and ccc are not adjacent, so 6 fits. `zz` (priority 0) stays.
        assert_eq!(
            render_to_string(&n, 30, 1)
                .unwrap()
                .trim_start_matches('l')
                .trim_start(),
            "bbb  zz  ccc"
        );
        // A cap of 0 drops every unpinned group member; the pinned one stays.
        let n: Node = Statusline::new("l")
            .segs(segs)
            .class("")
            .max_group("g", 0)
            .into();
        assert!(
            render_to_string(&n, 30, 1)
                .unwrap()
                .ends_with("    zz  ccc")
        );
        // A cap on an unknown group changes nothing.
        let a: Node = Statusline::new("l")
            .segs(vec![Seg::new("a"), Seg::new("b")])
            .max_group("nope", 0)
            .into();
        assert_eq!(render_to_string(&a, 10, 1).unwrap(), " l   a  b");
    }
}
