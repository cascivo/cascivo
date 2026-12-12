use ratatui::buffer::Buffer;
use ratatui::layout::{Alignment, Direction, Rect};
use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span, Text as RText};
use ratatui::widgets::{Paragraph, Widget as _, Wrap};

use crate::class::{ClassStyle, Flow, Role};
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width};
use crate::theme::Theme;

/// A piece of text with its own style: roles for colour, flags for emphasis.
///
/// Runs let one line mix styles (a dim path with a bold file name, a red `-3` next to a
/// green `+5`) where a [`text`](crate::text) node has a single style. A run's style is laid
/// over the node's classes, so unset fields inherit.
///
/// ```
/// use cascivo_tui::widgets::Run;
/// use cascivo_tui::Role;
///
/// let r = Run::new("-3").fg(Role::Danger).bold();
/// assert_eq!(r.content(), "-3");
/// ```
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Run {
    text: String,
    fg: Option<Role>,
    bg: Option<Role>,
    mods: Modifier,
}

impl Run {
    /// A run with no style of its own.
    pub fn new(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            ..Self::default()
        }
    }

    /// The run's text.
    pub fn content(&self) -> &str {
        &self.text
    }

    /// Foreground role.
    #[must_use]
    pub fn fg(mut self, role: Role) -> Self {
        self.fg = Some(role);
        self
    }

    /// Background role.
    #[must_use]
    pub fn bg(mut self, role: Role) -> Self {
        self.bg = Some(role);
        self
    }

    /// Bold.
    #[must_use]
    pub fn bold(mut self) -> Self {
        self.mods |= Modifier::BOLD;
        self
    }

    /// Dim.
    #[must_use]
    pub fn dim(mut self) -> Self {
        self.mods |= Modifier::DIM;
        self
    }

    /// Italic.
    #[must_use]
    pub fn italic(mut self) -> Self {
        self.mods |= Modifier::ITALIC;
        self
    }

    /// Underlined.
    #[must_use]
    pub fn underline(mut self) -> Self {
        self.mods |= Modifier::UNDERLINED;
        self
    }

    /// Foreground and background swapped.
    #[must_use]
    pub fn reverse(mut self) -> Self {
        self.mods |= Modifier::REVERSED;
        self
    }

    pub(super) fn has_fg(&self) -> bool {
        self.fg.is_some()
    }

    pub(super) fn style(&self, base: Style, theme: &Theme) -> Style {
        let mut s = base.add_modifier(self.mods);
        if let Some(r) = self.fg {
            s = s.fg(theme.color(r));
        }
        if let Some(r) = self.bg {
            s = s.bg(theme.color(r));
        }
        s
    }
}

impl From<&str> for Run {
    fn from(s: &str) -> Self {
        Self::new(s)
    }
}

impl From<String> for Run {
    fn from(s: String) -> Self {
        Self::new(s)
    }
}

pub(super) fn runs_width(runs: &[Run]) -> usize {
    runs.iter().map(|r| str_width(&r.text)).sum()
}

/// Draws `runs` on one row from `x`, at most `max` cells, ending in `…` when cut. Returns the
/// number of cells used.
pub(super) fn draw_runs(
    buf: &mut Buffer,
    x: u16,
    y: u16,
    runs: &[Run],
    max: usize,
    base: Style,
    theme: &Theme,
) -> usize {
    let total = runs_width(runs);
    let limit = if total > max {
        max.saturating_sub(1)
    } else {
        max
    };
    let (mut used, mut last) = (0usize, base);
    'out: for r in runs {
        last = r.style(base, theme);
        for ch in r.text.chars() {
            let w = str_width(ch.encode_utf8(&mut [0; 4]));
            if w == 0 {
                continue;
            }
            if used + w > limit {
                break 'out;
            }
            let at = x.saturating_add(u16::try_from(used).unwrap_or(u16::MAX));
            buf.set_stringn(at, y, ch.to_string(), w, last);
            used += w;
        }
    }
    if total > max && max > 0 {
        let at = x.saturating_add(u16::try_from(used).unwrap_or(u16::MAX));
        buf.set_stringn(at, y, "…", 1, last);
        used += 1;
    }
    used
}

struct Rich {
    runs: Vec<Run>,
}

/// One node of mixed-style text. Wraps by default (indentation is kept); `truncate` and
/// `nowrap` classes cut it to the width on one row per `\n`. `text-center` / `text-right`
/// align.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Run, rich};
///
/// let n: Node = rich(vec![Run::new("+5 ").fg(Role::Success), Run::new("-3").fg(Role::Danger)]);
/// assert_eq!(render_to_string(&n, 8, 1).unwrap(), "+5 -3");
/// ```
pub fn rich<M>(runs: Vec<Run>) -> Node<M> {
    Node::leaf("", Rich { runs })
}

impl Rich {
    fn lines<'a>(&'a self, base: Style, theme: &Theme) -> Vec<Line<'a>> {
        let mut lines = vec![Vec::<Span<'a>>::new()];
        for r in &self.runs {
            let st = r.style(base, theme);
            for (i, part) in r.text.split('\n').enumerate() {
                if i > 0 {
                    lines.push(Vec::new());
                }
                if let (false, Some(l)) = (part.is_empty(), lines.last_mut()) {
                    l.push(Span::styled(part, st));
                }
            }
        }
        lines.into_iter().map(Line::from).collect()
    }
}

impl<M> Widget<M> for Rich {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let flow = cx.class.flow.unwrap_or(Flow::Wrap);
        let align = match cx.class.align {
            Some(crate::class::TextAlign::Center) => Alignment::Center,
            Some(crate::class::TextAlign::Right) => Alignment::Right,
            _ => Alignment::Left,
        };
        if flow == Flow::Wrap {
            Paragraph::new(RText::from(self.lines(base, cx.theme)))
                .wrap(Wrap { trim: false })
                .style(base)
                .alignment(align)
                .render(area, buf);
            return;
        }
        buf.set_style(area, base);
        // Truncation works per source line, so split runs at newlines first.
        let mut y = area.y;
        let mut row: Vec<Run> = Vec::new();
        let mut flush = |row: &mut Vec<Run>, y: &mut u16| {
            if *y < area.y + area.height {
                let w = runs_width(row);
                let max = usize::from(area.width);
                let shift = match align {
                    Alignment::Left => 0,
                    Alignment::Center => max.saturating_sub(w) / 2,
                    Alignment::Right => max.saturating_sub(w),
                };
                let x = area.x + u16::try_from(shift).unwrap_or(0);
                let m = if flow == Flow::Truncate {
                    max
                } else {
                    max - shift
                };
                draw_trunc(buf, x, *y, row, m, base, cx.theme, flow == Flow::Truncate);
            }
            row.clear();
            *y += 1;
        };
        for r in &self.runs {
            for (i, part) in r.text.split('\n').enumerate() {
                if i > 0 {
                    flush(&mut row, &mut y);
                }
                row.push(Run {
                    text: part.to_owned(),
                    ..r.clone()
                });
            }
        }
        flush(&mut row, &mut y);
    }

    fn intrinsic_in(&self, axis: Direction, width: u16, cs: &ClassStyle) -> u16 {
        if axis == Direction::Vertical && cs.flow.unwrap_or(Flow::Wrap) == Flow::Wrap {
            let all: String = self.runs.iter().map(|r| r.text.as_str()).collect();
            let n = crate::node::wrapped_lines(&all, usize::from(width));
            return u16::try_from(n).unwrap_or(u16::MAX);
        }
        Widget::<M>::intrinsic(self, axis)
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        let all: String = self.runs.iter().map(|r| r.text.as_str()).collect();
        let n = match axis {
            Direction::Horizontal => all.lines().map(str_width).max().unwrap_or(0),
            Direction::Vertical => all.split('\n').count().max(1),
        };
        u16::try_from(n).unwrap_or(u16::MAX)
    }
}

/// `draw_runs`, but a plain cut (no `…`) when `ellipsis` is false.
#[allow(clippy::too_many_arguments)]
fn draw_trunc(
    buf: &mut Buffer,
    x: u16,
    y: u16,
    runs: &[Run],
    max: usize,
    base: Style,
    theme: &Theme,
    ellipsis: bool,
) {
    if ellipsis {
        draw_runs(buf, x, y, runs, max, base, theme);
        return;
    }
    let mut left = max;
    let mut at = x;
    for r in runs {
        if left == 0 {
            break;
        }
        let (nx, _) = buf.set_stringn(at, y, &r.text, left, r.style(base, theme));
        left -= usize::from(nx - at);
        at = nx;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;

    fn n(runs: Vec<Run>, class: &str) -> Node {
        rich(runs).class(class)
    }

    #[test]
    fn mixed_styles_on_one_line() {
        let node = n(
            vec![Run::new("ab").fg(Role::Danger), Run::new("cd").bold()],
            "",
        );
        let mut buf = Buffer::empty(Rect::new(0, 0, 6, 1));
        let t = Theme::default();
        crate::layout::render(&node, buf.area, &mut buf, &t, None).unwrap();
        assert_eq!(buf[(0, 0)].fg, t.color(Role::Danger));
        assert_ne!(buf[(2, 0)].fg, t.color(Role::Danger));
        assert!(buf[(2, 0)].modifier.contains(Modifier::BOLD));
        assert!(!buf[(0, 0)].modifier.contains(Modifier::BOLD));
    }

    #[test]
    fn wrap_keeps_indent() {
        let node = n(vec!["    indented line here".into()], "");
        let s = render_to_string(&node, 12, 3).unwrap();
        assert!(s.starts_with("    indented"), "{s:?}");
    }

    #[test]
    fn truncate_cuts_across_runs() {
        let node = n(vec!["hello ".into(), Run::new("world").bold()], "truncate");
        assert_eq!(render_to_string(&node, 8, 1).unwrap(), "hello w…");
        let node = n(vec!["hello ".into(), "world".into()], "nowrap");
        assert_eq!(render_to_string(&node, 8, 1).unwrap(), "hello wo");
    }

    #[test]
    fn newline_starts_a_row() {
        let node = n(vec!["a\nb".into(), "c".into()], "truncate");
        assert_eq!(render_to_string(&node, 4, 2).unwrap(), "a\nbc");
    }

    #[test]
    fn wide_glyphs_truncate_on_cell_boundary() {
        let node = n(vec!["日本語".into()], "truncate");
        assert_eq!(render_to_string(&node, 5, 1).unwrap(), "日本…");
    }
}
