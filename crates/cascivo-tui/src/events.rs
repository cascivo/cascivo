//! Terminal input beyond keys: mouse events routed to nodes, and the terminal features
//! [`run_with`](crate::run_with) can switch on ([`RunOptions`](crate::RunOptions)).
//!
//! # Mouse routing
//!
//! Every render records a *hit map* ([`LayoutOut::hits`](crate::layout::LayoutOut::hits)):
//! the rect of each visible node that has an [`id`](crate::Node::id), in paint order. A
//! mouse event goes to the topmost node under the pointer ([`Widget::on_mouse`], then
//! [`Node::on_mouse`]); when it returns `None` the event bubbles to the nearest ancestor with
//! an id, then to [`App::mouse`](crate::App::mouse).
//!
//! - **Click**: a left press on a focusable node also focuses it (before its handler runs).
//! - **Drag**: after a press, drags and the release go to the node the press hit (capture),
//!   even when the pointer leaves it.
//! - **Wheel**: goes to the node under the pointer, not the focused one.
//! - **Hover**: moves go to the node under the pointer; [`Runtime::hovered`] names it, and a
//!   change of hovered node redraws.
//! - **Right click**: a `Down(MouseButton::Right)` like any other press (no focus change).
//! - **Modal**: while a modal is open, only its subtree is hit; an event elsewhere goes to the
//!   modal root's handler (so a click outside can close it).
//!
//! [`Widget::on_mouse`]: crate::node::Widget::on_mouse
//! [`Node::on_mouse`]: crate::Node::on_mouse
//! [`Runtime::hovered`]: crate::Runtime::hovered

use std::time::{Duration, Instant};

use ratatui::crossterm::event::{KeyModifiers, MouseButton, MouseEventKind};
use ratatui::layout::Rect;

/// A mouse event as a node sees it.
///
/// ```
/// use cascivo_tui::events::Mouse;
/// use ratatui::crossterm::event::{MouseButton, MouseEventKind};
/// use ratatui::layout::Rect;
///
/// let m = Mouse::new(MouseEventKind::Down(MouseButton::Left), 5, 3, Rect::new(4, 2, 10, 4));
/// assert_eq!(m.local(), Some((1, 1)));
/// assert!(m.is_click());
/// ```
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Mouse {
    /// What happened (press, release, drag, move, wheel).
    pub kind: MouseEventKind,
    /// Pointer column on the screen.
    pub column: u16,
    /// Pointer row on the screen.
    pub row: u16,
    /// Modifiers held.
    pub modifiers: KeyModifiers,
    /// The inner rect (inside border and padding) of the node receiving the event; for a
    /// bubbled event, of the ancestor now handling it.
    pub area: Rect,
    /// The item (row) under the pointer, when the node the event was routed to recorded
    /// per-item hits ([`RenderCx::hit_item`](crate::layout::RenderCx::hit_item); `vlist`,
    /// `vtable`, `table`, `list` and `tree` do). Kept while the event bubbles, so an
    /// ancestor or [`App::mouse`](crate::App::mouse) can open a context menu for that row.
    pub item: Option<usize>,
    /// Click count of the press this event belongs to: 1, 2 or 3 for a press (and the drags
    /// and release that follow it) on the same node and item within
    /// [`CLICK_INTERVAL`] of the previous one (a fourth starts again at 1); 0 for moves and
    /// wheel.
    pub clicks: u8,
}

/// Longest gap between presses that still counts as a double or triple click.
pub const CLICK_INTERVAL: std::time::Duration = std::time::Duration::from_millis(500);

impl Mouse {
    /// An event with no modifiers.
    pub fn new(kind: MouseEventKind, column: u16, row: u16, area: Rect) -> Self {
        Self {
            kind,
            column,
            row,
            modifiers: KeyModifiers::NONE,
            area,
            item: None,
            clicks: u8::from(matches!(kind, MouseEventKind::Down(_))),
        }
    }

    /// Sets [`clicks`](Self::clicks).
    #[must_use]
    pub fn with_clicks(mut self, clicks: u8) -> Self {
        self.clicks = clicks;
        self
    }

    /// A left press that is the second of a double click.
    pub fn is_double_click(&self) -> bool {
        self.is_click() && self.clicks == 2
    }

    /// The pointer relative to [`area`](Self::area)'s top-left corner, or `None` when it is
    /// outside (a captured drag can leave the node).
    pub fn local(&self) -> Option<(u16, u16)> {
        let a = self.area;
        let inside = self.column >= a.x
            && self.row >= a.y
            && self.column < a.x.saturating_add(a.width)
            && self.row < a.y.saturating_add(a.height);
        inside.then(|| (self.column - a.x, self.row - a.y))
    }

    /// A left-button press.
    pub fn is_click(&self) -> bool {
        self.kind == MouseEventKind::Down(MouseButton::Left)
    }

    /// A right-button press.
    pub fn is_right_click(&self) -> bool {
        self.kind == MouseEventKind::Down(MouseButton::Right)
    }

    /// Sets [`item`](Self::item).
    #[must_use]
    pub fn with_item(mut self, item: Option<usize>) -> Self {
        self.item = item;
        self
    }

    /// `Some(1)` for wheel down, `Some(-1)` for wheel up, else `None`.
    pub fn wheel(&self) -> Option<i8> {
        match self.kind {
            MouseEventKind::ScrollDown => Some(1),
            MouseEventKind::ScrollUp => Some(-1),
            _ => None,
        }
    }
}

/// Counts double and triple clicks for a loop that routes the mouse itself (the
/// [`Runtime`](crate::Runtime) uses one per app). A press on the same button and target within
/// [`CLICK_INTERVAL`] of the previous press counts up to 3, then starts again at 1; drags and the
/// release repeat the count of their press; moves and wheel count 0. `T` is whatever identifies
/// a target in the app (a node id, a `(id, row)` pair, …).
///
/// ```
/// use cascivo_tui::events::ClickCounter;
/// use ratatui::crossterm::event::{MouseButton, MouseEventKind};
/// use std::time::Duration;
///
/// let down = MouseEventKind::Down(MouseButton::Left);
/// let ms = Duration::from_millis;
/// let mut c = ClickCounter::new();
/// assert_eq!(c.count(down, "row-3", ms(0)), 1);
/// assert_eq!(c.count(down, "row-3", ms(200)), 2);
/// assert_eq!(c.count(MouseEventKind::Up(MouseButton::Left), "row-3", ms(250)), 2);
/// assert_eq!(c.count(down, "row-4", ms(300)), 1);
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ClickCounter<T> {
    last: Option<(Duration, MouseButton, T, u8)>,
    interval: Duration,
    epoch: Option<Instant>,
}

impl<T> Default for ClickCounter<T> {
    fn default() -> Self {
        Self::new()
    }
}

impl<T> ClickCounter<T> {
    /// A counter with the default [`CLICK_INTERVAL`].
    pub fn new() -> Self {
        Self::with_interval(CLICK_INTERVAL)
    }

    /// A counter that still counts presses `interval` apart as one multi-click.
    pub fn with_interval(interval: Duration) -> Self {
        Self {
            last: None,
            interval,
            epoch: None,
        }
    }

    /// The count of the last press (0 before any).
    pub fn last(&self) -> u8 {
        self.last.as_ref().map_or(0, |l| l.3)
    }

    /// Forgets the last press, so the next one counts 1.
    pub fn reset(&mut self) {
        self.last = None;
    }
}

impl<T: PartialEq> ClickCounter<T> {
    /// The click count of `kind` on `target` at time `now` (any monotonic clock).
    pub fn count(&mut self, kind: MouseEventKind, target: T, now: Duration) -> u8 {
        match kind {
            MouseEventKind::Down(button) => {
                let count = match &self.last {
                    Some((at, b, t, n))
                        if *b == button
                            && *t == target
                            && *n < 3
                            && now.saturating_sub(*at) <= self.interval =>
                    {
                        n + 1
                    }
                    _ => 1,
                };
                self.last = Some((now, button, target, count));
                count
            }
            MouseEventKind::Drag(_) | MouseEventKind::Up(_) => self.last(),
            _ => 0,
        }
    }

    /// [`count`](Self::count) on an [`Instant`] clock: the first call sets the epoch. Use one
    /// clock per counter (do not mix with `count`).
    ///
    /// ```
    /// use cascivo_tui::events::ClickCounter;
    /// use ratatui::crossterm::event::{MouseButton, MouseEventKind};
    /// use std::time::{Duration, Instant};
    ///
    /// let down = MouseEventKind::Down(MouseButton::Left);
    /// let t0 = Instant::now();
    /// let mut c = ClickCounter::new();
    /// assert_eq!(c.count_at(down, 7, t0), 1);
    /// assert_eq!(c.count_at(down, 7, t0 + Duration::from_millis(200)), 2);
    /// ```
    pub fn count_at(&mut self, kind: MouseEventKind, target: T, now: Instant) -> u8 {
        let epoch = *self.epoch.get_or_insert(now);
        self.count(kind, target, now.saturating_duration_since(epoch))
    }
}

/// One entry of the hit map: a visible node with an id and where it was drawn.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Hit {
    /// The node's id.
    pub id: String,
    /// The node's outer rect (border included); hit testing uses this.
    pub area: Rect,
    /// The rect inside border and padding, as passed to [`Mouse::area`].
    pub inner: Rect,
    /// `Some(i)` for a per-item hit a widget recorded for its item `i` (drawn after the
    /// node's own hit, so it is the topmost); `None` for the node itself.
    pub item: Option<usize>,
}

/// The topmost hit at `(column, row)`: the last entry of `hits` (paint order) whose area
/// contains the point.
pub fn hit_test(hits: &[Hit], column: u16, row: u16) -> Option<&Hit> {
    hits.iter().rev().find(|h| {
        let a = h.area;
        column >= a.x
            && row >= a.y
            && column < a.x.saturating_add(a.width)
            && row < a.y.saturating_add(a.height)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_and_hit_test() {
        let m = Mouse::new(MouseEventKind::Moved, 3, 3, Rect::new(4, 2, 2, 2));
        assert_eq!(m.local(), None);
        assert_eq!(m.wheel(), None);
        let hits = vec![
            Hit {
                id: "outer".into(),
                area: Rect::new(0, 0, 10, 10),
                inner: Rect::new(1, 1, 8, 8),
                item: None,
            },
            Hit {
                id: "inner".into(),
                area: Rect::new(2, 2, 3, 3),
                inner: Rect::new(2, 2, 3, 3),
                item: None,
            },
        ];
        assert_eq!(hit_test(&hits, 3, 3).map(|h| h.id.as_str()), Some("inner"));
        assert_eq!(hit_test(&hits, 8, 8).map(|h| h.id.as_str()), Some("outer"));
        assert_eq!(hit_test(&hits, 10, 0), None);
    }

    #[test]
    fn count_at_matches_count_on_an_instant_clock() {
        let down = MouseEventKind::Down(MouseButton::Left);
        let t0 = Instant::now();
        let ms = Duration::from_millis;
        let mut c = ClickCounter::new();
        assert_eq!(c.count_at(down, 1, t0 + ms(1000)), 1);
        assert_eq!(c.count_at(down, 1, t0 + ms(1200)), 2);
        assert_eq!(c.count_at(down, 1, t0 + ms(1300)), 3);
        assert_eq!(c.count_at(down, 1, t0 + ms(1400)), 1);
        assert_eq!(c.count_at(down, 1, t0 + ms(9000)), 1);
    }
}
