use ratatui::buffer::Buffer;
use ratatui::layout::{Direction, Rect};

use crate::class::Role;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width};

const BRAILLE: &[&str] = &["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const ASCII: &[&str] = &["|", "/", "-", "\\"];

/// The frame index for `elapsed_ms` at `fps` frames per second. Feed it a
/// [`Cmd::tick`](crate::Cmd::tick) clock and pass the result to [`spinner`].
///
/// ```
/// use cascivo_tui::widgets::spinner_frame;
///
/// assert_eq!(spinner_frame(250, 10), 2);
/// ```
pub fn spinner_frame(elapsed_ms: u64, fps: u32) -> usize {
    usize::try_from(elapsed_ms * u64::from(fps) / 1000).unwrap_or(usize::MAX)
}

/// A spinner under construction; converts into a [`Node`] with `.into()`.
pub struct Spinner {
    frame: usize,
    label: String,
    ascii: bool,
}

/// A one-row spinner glyph in the accent colour, then `label`. The app owns the clock: pass a
/// growing `frame` (it wraps) from a tick, so renders stay deterministic. `label` truncates.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::spinner;
///
/// let n: Node = spinner(1, "loading").into();
/// assert_eq!(render_to_string(&n, 12, 1).unwrap(), "⠙ loading");
/// ```
pub fn spinner(frame: usize, label: &str) -> Spinner {
    Spinner {
        frame,
        label: label.to_owned(),
        ascii: false,
    }
}

impl Spinner {
    /// Uses `| / - \` for terminals without braille.
    #[must_use]
    pub fn ascii(mut self) -> Self {
        self.ascii = true;
        self
    }

    fn glyph(&self) -> &'static str {
        let f = if self.ascii { ASCII } else { BRAILLE };
        f[self.frame % f.len()]
    }
}

impl<M> From<Spinner> for Node<M> {
    fn from(s: Spinner) -> Self {
        Node::leaf("", s)
    }
}

impl<M> Widget<M> for Spinner {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let (x, _) = buf.set_stringn(
            area.x,
            area.y,
            self.glyph(),
            1,
            base.fg(cx.theme.color(Role::Accent)),
        );
        if !self.label.is_empty() && x + 1 < area.x + area.width {
            let w = usize::from(area.x + area.width - x - 1);
            let s = crate::node::truncate(&self.label, w);
            buf.set_stringn(x + 1, area.y, &s, w, base);
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => 1,
            Direction::Horizontal => {
                let l = if self.label.is_empty() {
                    0
                } else {
                    str_width(&self.label) + 1
                };
                u16::try_from(1 + l).unwrap_or(u16::MAX)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;

    #[test]
    fn frames_cycle() {
        let at = |f| render_to_string(&Node::<()>::from(spinner(f, "")), 3, 1).unwrap();
        assert_eq!(at(0), "⠋");
        assert_eq!(at(10), "⠋");
        assert_eq!(at(11), "⠙");
        let a: Node = spinner(5, "x").ascii().into();
        assert_eq!(render_to_string(&a, 3, 1).unwrap(), "/ x");
    }

    #[test]
    fn label_truncates() {
        let n: Node = spinner(0, "abcdef").into();
        assert_eq!(render_to_string(&n, 5, 1).unwrap(), "⠋ ab…");
    }

    #[test]
    fn frame_from_clock() {
        assert_eq!(spinner_frame(0, 12), 0);
        assert_eq!(spinner_frame(1000, 12), 12);
    }
}
