//! Shared helpers for the focusable widgets (key filtering, scroll memory).

use std::cell::Cell;
use std::rc::Rc;

use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use ratatui::layout::Rect;

/// A scroll position the app can keep across frames.
///
/// Widgets are rebuilt on every `view`, so a bare widget scrolls just enough to keep the
/// selection visible *starting from the top*. Pass the same `Scroll` (cloned handle) on every
/// build with `.scroll(&scroll)` and the window moves minimally instead: it stays put while
/// the selection moves inside it.
///
/// [`scroll_by`](Self::scroll_by) (the mouse wheel over a `vlist` or `tree`) moves the window
/// and *detaches* it from the selection: later renders keep the offset even when the
/// selection is off screen. The next key that moves the selection re-attaches it (the widget
/// calls [`follow_once`](Self::follow_once)), so the view snaps back only then.
///
/// ```
/// use cascivo_tui::widgets::Scroll;
///
/// let s = Scroll::default();
/// assert_eq!(s.offset(), 0);
/// assert_eq!(s.row_at(0), None); // not rendered yet
/// ```
#[derive(Debug, Clone, Default)]
pub struct Scroll(Rc<ScrollState>);

#[derive(Debug, Default)]
struct ScrollState {
    off: Cell<usize>,
    /// Set by `scroll_by`: render keeps the offset instead of following the selection.
    detached: Cell<bool>,
    /// Items at the last render.
    len: Cell<usize>,
    /// Body rect and row height at the last render, for `row_at` and `scroll_by` clamping.
    view: Cell<Rect>,
    row_h: Cell<u16>,
}

impl Scroll {
    /// The first visible row as of the last render.
    pub fn offset(&self) -> usize {
        self.0.off.get()
    }

    /// Moves the window by `d` rows (negative is up), clamped to the content as of the last
    /// render, and detaches it from the selection until [`follow_once`](Self::follow_once).
    pub fn scroll_by(&self, d: isize) {
        let s = &self.0;
        let max = s.len.get().saturating_sub(self.rows());
        let off = s.off.get().saturating_add_signed(d).min(max);
        s.off.set(off);
        s.detached.set(true);
    }

    /// Re-attaches the window to the selection: the next render scrolls the least needed to
    /// show it. List-like widgets call this when a key moves the selection; call it yourself
    /// after moving the selection from code.
    pub fn follow_once(&self) {
        self.0.detached.set(false);
    }

    /// Whether [`scroll_by`](Self::scroll_by) detached the window from the selection.
    pub fn is_detached(&self) -> bool {
        self.0.detached.get()
    }

    /// The screen cell `(x, y)` of the top-left of item `i` as of the last render, or `None`
    /// when it is not on screen. Use it to anchor a popup at a row.
    pub fn row_at(&self, i: usize) -> Option<(u16, u16)> {
        let s = &self.0;
        let off = s.off.get();
        let rel = i.checked_sub(off)?;
        if i >= s.len.get() || rel >= self.rows() {
            return None;
        }
        let v = s.view.get();
        let dy = u16::try_from(rel).ok()?.checked_mul(s.row_h.get().max(1))?;
        Some((v.x, v.y.checked_add(dy)?))
    }

    /// Whole rows that fit the last rendered view.
    fn rows(&self) -> usize {
        let s = &self.0;
        usize::from(s.view.get().height / s.row_h.get().max(1))
    }

    /// Records the body rect and row height of this render (for `row_at` / `scroll_by`).
    pub(super) fn set_view(&self, body: Rect, row_h: u16) {
        self.0.view.set(body);
        self.0.row_h.set(row_h.max(1));
    }

    /// Moves the window the least needed so `selected` is inside `rows` rows of `len` items
    /// (only clamps while detached); returns the new offset.
    pub(super) fn follow(&self, selected: usize, len: usize, rows: usize) -> usize {
        let s = &self.0;
        let rows = rows.max(1);
        let mut off = s.off.get();
        if !s.detached.get() {
            if selected < off {
                off = selected;
            } else if selected >= off + rows {
                off = selected + 1 - rows;
            }
        }
        off = off.min(len.saturating_sub(rows));
        s.off.set(off);
        s.len.set(len);
        off
    }
}

/// Key presses and repeats only; a release never acts.
pub(super) fn pressed(key: &KeyEvent) -> bool {
    key.kind != KeyEventKind::Release
}

/// No Ctrl/Alt held (Shift is fine: it makes uppercase letters).
pub(super) fn plain(key: &KeyEvent) -> bool {
    !key.modifiers
        .intersects(KeyModifiers::CONTROL | KeyModifiers::ALT)
}

/// What a mouse event asks of a list-like widget.
pub(super) enum Pick {
    /// Select this (already clamped) index.
    Select(usize),
    /// Activate this index (a second left click on the selected row).
    Activate(usize),
}

/// Maps a mouse event on a list-like widget to a selection: a left or right press on a row
/// selects it (a left press on the already-selected row activates), the wheel moves the
/// selection by one and clamps like `j`/`k`. `row` is the pointer row relative to the first
/// body row; `offset` is the scroll offset from the last render and `rows` the body height.
pub(super) fn pick(
    ev: &crate::events::Mouse,
    len: usize,
    selected: usize,
    offset: usize,
    row: Option<u16>,
    rows: usize,
) -> Option<Pick> {
    if len == 0 {
        return None;
    }
    let sel = selected.min(len - 1);
    if let Some(w) = ev.wheel() {
        let to = if w > 0 {
            (sel + 1).min(len - 1)
        } else {
            sel.saturating_sub(1)
        };
        return Some(Pick::Select(to));
    }
    if !(ev.is_click() || ev.is_right_click()) {
        return None;
    }
    let i = match ev.item {
        Some(i) => i,
        None => {
            let row = usize::from(row?);
            if row >= rows {
                return None;
            }
            offset + row
        }
    };
    if i >= len {
        return None;
    }
    if ev.is_click() && i == sel {
        Some(Pick::Activate(i))
    } else {
        Some(Pick::Select(i))
    }
}

/// What a navigation key asks of a list-like widget.
pub(super) enum Nav {
    /// Select this (already clamped) index.
    Move(usize),
    /// Activate the selected row.
    Activate,
}

/// `j`/`k`/`↓`/`↑` move by one and clamp (no wrap); Enter activates. Empty collections
/// consume nothing.
pub(super) fn nav(key: &KeyEvent, len: usize, selected: usize) -> Option<Nav> {
    if len == 0 || !pressed(key) || !plain(key) {
        return None;
    }
    let sel = selected.min(len - 1);
    match key.code {
        KeyCode::Char('j') | KeyCode::Down => Some(Nav::Move((sel + 1).min(len - 1))),
        KeyCode::Char('k') | KeyCode::Up => Some(Nav::Move(sel.saturating_sub(1))),
        KeyCode::Enter => Some(Nav::Activate),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scroll_by_detaches_until_follow_once() {
        let s = Scroll::default();
        s.set_view(Rect::new(2, 5, 10, 4), 1);
        assert_eq!(s.follow(0, 100, 4), 0);
        s.scroll_by(10);
        assert!(s.is_detached());
        // Selection 0 is off screen, but the detached window stays.
        assert_eq!(s.follow(0, 100, 4), 10);
        assert_eq!(s.row_at(11), Some((2, 6)));
        assert_eq!(s.row_at(0), None);
        assert_eq!(s.row_at(14), None);
        s.scroll_by(-100);
        assert_eq!(s.offset(), 0);
        s.scroll_by(1000);
        assert_eq!(s.offset(), 96);
        s.follow_once();
        assert_eq!(s.follow(0, 100, 4), 0);
    }

    #[test]
    fn row_at_with_tall_rows() {
        let s = Scroll::default();
        s.set_view(Rect::new(0, 1, 10, 6), 2);
        s.follow(5, 10, 3);
        assert_eq!(s.offset(), 3);
        assert_eq!(s.row_at(4), Some((0, 3)));
        assert_eq!(s.row_at(6), None);
    }
}
