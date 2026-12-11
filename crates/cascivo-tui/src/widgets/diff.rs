use ratatui::buffer::Buffer;
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use crate::class::Role;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width, truncate};

/// What a line of unified-diff text is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DiffLine {
    /// `diff --git`, `index`, `---`, `+++`, `new file mode` and similar headers.
    Meta,
    /// `@@ -1,3 +1,4 @@`.
    Hunk,
    /// `+text`.
    Added,
    /// `-text`.
    Removed,
    /// Anything else (context, `\ No newline at end of file`).
    Context,
}

/// Classifies one line of unified-diff text. Inside a hunk, `---`/`+++` are content (a removed
/// `-- comment`); before the first hunk of a file they are headers.
///
/// ```
/// use cascivo_tui::widgets::{DiffLine, diff_kinds};
///
/// let k = diff_kinds("--- a/f\n+++ b/f\n@@ -1 +1 @@\n-old\n+new\n same");
/// assert_eq!(k[0], DiffLine::Meta);
/// assert_eq!(k[3], DiffLine::Removed);
/// assert_eq!(k[5], DiffLine::Context);
/// ```
pub fn diff_kinds(text: &str) -> Vec<DiffLine> {
    let mut in_hunk = false;
    text.lines()
        .map(|l| {
            if l.starts_with("diff ") {
                in_hunk = false;
                return DiffLine::Meta;
            }
            if l.starts_with("@@") {
                in_hunk = true;
                return DiffLine::Hunk;
            }
            if !in_hunk {
                return if l.is_empty() {
                    DiffLine::Context
                } else {
                    DiffLine::Meta
                };
            }
            match l.as_bytes().first() {
                Some(b'+') => DiffLine::Added,
                Some(b'-') => DiffLine::Removed,
                _ => DiffLine::Context,
            }
        })
        .collect()
}

struct Diff {
    lines: Vec<(DiffLine, String)>,
}

/// A unified diff, one row per line, coloured by role: added `success`, removed `danger`,
/// hunk headers `info` + bold, meta lines muted + bold. Long lines are cut with `…`; wrap it
/// in a [`scroll_view`](super::scroll_view) with `diff_height` rows for a long diff. Tabs
/// become four spaces.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::diff;
///
/// let n: Node = diff("@@ -1 +1 @@\n-a\n+b");
/// assert_eq!(render_to_string(&n, 12, 3).unwrap(), "@@ -1 +1 @@\n-a\n+b");
/// ```
pub fn diff<M>(text: &str) -> Node<M> {
    let text = text.replace('\t', "    ");
    let kinds = diff_kinds(&text);
    let lines = kinds
        .into_iter()
        .zip(text.lines())
        .map(|(k, l)| (k, l.to_owned()))
        .collect();
    Node::leaf("", Diff { lines })
}

/// Rows [`diff`] needs for `text`.
pub fn diff_height(text: &str) -> usize {
    text.lines().count()
}

impl<M> Widget<M> for Diff {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        for (i, (kind, line)) in self.lines.iter().take(usize::from(area.height)).enumerate() {
            let y = area.y + u16::try_from(i).unwrap_or(0);
            let style = match kind {
                DiffLine::Added => base.fg(cx.theme.color(Role::Success)),
                DiffLine::Removed => base.fg(cx.theme.color(Role::Danger)),
                DiffLine::Hunk => base
                    .fg(cx.theme.color(Role::Info))
                    .add_modifier(Modifier::BOLD),
                DiffLine::Meta => base
                    .fg(cx.theme.color(Role::Muted))
                    .add_modifier(Modifier::BOLD),
                DiffLine::Context => base,
            };
            let w = usize::from(area.width);
            buf.set_stringn(area.x, y, truncate(line, w), w, style);
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        let n = match axis {
            Direction::Vertical => self.lines.len(),
            Direction::Horizontal => self
                .lines
                .iter()
                .map(|(_, l)| str_width(l))
                .max()
                .unwrap_or(0),
        };
        u16::try_from(n).unwrap_or(u16::MAX)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;
    use crate::theme::Theme;

    const D: &str = "diff --git a/f b/f\nindex 1..2 100644\n--- a/f\n+++ b/f\n@@ -1,3 +1,3 @@ fn x\n ctx\n--- sql comment\n+new\n\\ No newline";

    #[test]
    fn classifies() {
        use DiffLine::*;
        assert_eq!(
            diff_kinds(D),
            vec![
                Meta, Meta, Meta, Meta, Hunk, Context, Removed, Added, Context
            ]
        );
    }

    #[test]
    fn roles_in_cells() {
        let n: Node = diff(D);
        let area = Rect::new(0, 0, 30, 9);
        let mut buf = Buffer::empty(area);
        let t = Theme::default();
        crate::layout::render(&n, area, &mut buf, &t, None).unwrap();
        assert_eq!(buf[(0, 7)].fg, t.color(Role::Success));
        assert_eq!(buf[(0, 6)].fg, t.color(Role::Danger));
        assert_eq!(buf[(0, 4)].fg, t.color(Role::Info));
        assert_eq!(buf[(0, 0)].fg, t.color(Role::Muted));
        assert_ne!(buf[(1, 5)].fg, t.color(Role::Success));
    }

    #[test]
    fn long_line_cut_and_height() {
        let n: Node = diff("@@ @@\n+abcdefghij");
        assert_eq!(render_to_string(&n, 6, 2).unwrap(), "@@ @@\n+abcd…");
        assert_eq!(diff_height(D), 9);
    }
}
