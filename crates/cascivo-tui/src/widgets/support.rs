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
    /// Rows queued by `scroll_by_deferred`, applied and clamped by the next `follow`.
    pending: Cell<isize>,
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

    /// Queues a move of `d` rows (negative is up) and detaches the window. Unlike
    /// [`scroll_by`](Self::scroll_by) nothing moves now: the next render applies the delta
    /// and clamps it against that frame's length, so a wheel burst that arrives while the
    /// content grows or shrinks lands where it should. [`offset`](Self::offset) keeps the
    /// last rendered value until then; [`pending`](Self::pending) is the queued delta.
    ///
    /// ```
    /// use cascivo_tui::widgets::Scroll;
    ///
    /// let s = Scroll::default();
    /// s.scroll_by_deferred(5);
    /// s.scroll_by_deferred(2);
    /// assert_eq!((s.offset(), s.pending()), (0, 7));
    /// assert_eq!(s.follow(0, 100, 10), 7); // applied at the next render
    /// assert_eq!(s.pending(), 0);
    /// ```
    pub fn scroll_by_deferred(&self, d: isize) {
        let s = &self.0;
        s.pending.set(s.pending.get().saturating_add(d));
        s.detached.set(true);
    }

    /// The delta queued by [`scroll_by_deferred`](Self::scroll_by_deferred) and not yet
    /// applied by a render.
    pub fn pending(&self) -> isize {
        self.0.pending.get()
    }

    /// Detaches the window from the selection without moving it: renders keep the offset
    /// (clamped to the content) until [`follow_once`](Self::follow_once).
    pub fn detach(&self) {
        self.0.detached.set(true);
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

    /// [`set_view`](Self::set_view) with `body` and `row_h`, then [`follow`](Self::follow):
    /// the item range to draw this frame. Rows that fit are `body.height / row_h`.
    ///
    /// ```
    /// use cascivo_tui::widgets::Scroll;
    /// use ratatui::layout::Rect;
    ///
    /// let s = Scroll::default();
    /// assert_eq!(s.window(Rect::new(0, 0, 10, 3), 1, 10, 5), 3..6);
    /// assert_eq!(s.row_at(4), Some((0, 1)));
    /// ```
    pub fn window(
        &self,
        body: Rect,
        row_h: u16,
        len: usize,
        selected: usize,
    ) -> std::ops::Range<usize> {
        self.set_view(body, row_h);
        let rows = self.rows();
        if len == 0 || rows == 0 {
            self.0.len.set(len);
            return 0..0;
        }
        let off = self.follow(selected.min(len - 1), len, rows);
        off..(off + rows).min(len)
    }

    /// Whole rows that fit the last rendered view.
    fn rows(&self) -> usize {
        let s = &self.0;
        usize::from(s.view.get().height / s.row_h.get().max(1))
    }

    /// Records the body rect and row height of this render (for `row_at` / `scroll_by`).
    /// Call it from your own widget's `render` before [`follow`](Self::follow) when you keep
    /// the window math in an app-owned view.
    pub fn set_view(&self, body: Rect, row_h: u16) {
        self.0.view.set(body);
        self.0.row_h.set(row_h.max(1));
    }

    /// Moves the window the least needed so `selected` is inside `rows` rows of `len` items
    /// (only clamps while detached); returns the new offset.
    pub fn follow(&self, selected: usize, len: usize, rows: usize) -> usize {
        let s = &self.0;
        let rows = rows.max(1);
        let mut off = s.off.get().saturating_add_signed(s.pending.replace(0));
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

/// Which navigation keys a [`vlist`](super::vlist) / [`tree`](super::tree) handles beyond the
/// arrows, `Home`/`End` and `Enter`. The default keeps the historical behaviour: vim keys on,
/// the rest off.
///
/// ```
/// use cascivo_tui::widgets::NavKeys;
///
/// let k = NavKeys::arrows_only().jump(true);
/// assert!(!k.vim && k.jump && !k.page);
/// assert!(NavKeys::default().vim);
/// ```
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub struct NavKeys {
    /// `j`/`k` move (and `h`/`l` fold in a tree). Off for a list under a text field.
    pub vim: bool,
    /// `g` / `G` jump to the first / last row.
    pub jump: bool,
    /// `PageUp` / `PageDown` in a tree (a `vlist` always pages).
    pub page: bool,
    /// `Space` folds the selected branch in a tree.
    pub space_fold: bool,
}

impl Default for NavKeys {
    fn default() -> Self {
        Self {
            vim: true,
            jump: false,
            page: false,
            space_fold: false,
        }
    }
}

impl NavKeys {
    /// Arrows, `Home`/`End` and `Enter` only: letters stay free for a text field.
    pub fn arrows_only() -> Self {
        Self {
            vim: false,
            ..Self::default()
        }
    }

    /// Every optional key on: vim, `g`/`G`, pages and `Space` folding.
    pub fn all() -> Self {
        Self {
            vim: true,
            jump: true,
            page: true,
            space_fold: true,
        }
    }

    /// Sets [`vim`](Self::vim).
    #[must_use]
    pub fn vim(mut self, on: bool) -> Self {
        self.vim = on;
        self
    }

    /// Sets [`jump`](Self::jump).
    #[must_use]
    pub fn jump(mut self, on: bool) -> Self {
        self.jump = on;
        self
    }

    /// Sets [`page`](Self::page).
    #[must_use]
    pub fn page(mut self, on: bool) -> Self {
        self.page = on;
        self
    }

    /// Sets [`space_fold`](Self::space_fold).
    #[must_use]
    pub fn space_fold(mut self, on: bool) -> Self {
        self.space_fold = on;
        self
    }

    /// The index `key` moves a selection to in a flat collection of `len` rows, or `None`
    /// when these keys do not handle it (or `len` is 0). Use it to drive an app's own table,
    /// select or settings list with the same keys as a [`vlist`](super::vlist).
    ///
    /// `↑`/`↓` move by one and clamp, `Home`/`End` jump; `j`/`k` with [`vim`](Self::vim),
    /// `g`/`G` with [`jump`](Self::jump), `PageUp`/`PageDown` by `page` rows with
    /// [`page`](Self::page). Releases and Ctrl/Alt chords are ignored; `Enter` is left to the
    /// caller.
    ///
    /// An empty collection (`len == 0`) gets `None` for every key, since no index exists. An
    /// app that treats a nav key on an empty list as "select row 0" (for example to keep row
    /// 0 selected when the list fills) asks [`handles`](Self::handles), which answers without
    /// a length: `nav.apply(&key, sel, len, page).or((len == 0 && nav.handles(&key)).then_some(0))`.
    ///
    /// ```
    /// use cascivo_tui::widgets::NavKeys;
    /// use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
    ///
    /// let k = |c| KeyEvent::new(c, KeyModifiers::NONE);
    /// let nav = NavKeys::default().page(true);
    /// assert_eq!(nav.apply(&k(KeyCode::Down), 3, 10, 4), Some(4));
    /// assert_eq!(nav.apply(&k(KeyCode::PageDown), 8, 10, 4), Some(9));
    /// assert_eq!(nav.apply(&k(KeyCode::Char('G')), 0, 10, 4), None); // jump is off
    /// ```
    pub fn apply(&self, key: &KeyEvent, selected: usize, len: usize, page: usize) -> Option<usize> {
        if len == 0 || !pressed(key) || !plain(key) {
            return None;
        }
        let last = len - 1;
        let sel = selected.min(last);
        let page = page.max(1);
        match key.code {
            KeyCode::Down => Some((sel + 1).min(last)),
            KeyCode::Up => Some(sel.saturating_sub(1)),
            KeyCode::Char('j') if self.vim => Some((sel + 1).min(last)),
            KeyCode::Char('k') if self.vim => Some(sel.saturating_sub(1)),
            KeyCode::Home => Some(0),
            KeyCode::End => Some(last),
            KeyCode::Char('g') if self.jump => Some(0),
            KeyCode::Char('G') if self.jump => Some(last),
            KeyCode::PageUp if self.page => Some(sel.saturating_sub(page)),
            KeyCode::PageDown if self.page => Some((sel + page).min(last)),
            _ => None,
        }
    }

    /// Whether [`apply`](Self::apply) acts on `key` for a non-empty collection: the same
    /// question asked without a length, so an empty list can tell a nav key from any other.
    ///
    /// ```
    /// use cascivo_tui::widgets::NavKeys;
    /// use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
    ///
    /// let k = |c| KeyEvent::new(c, KeyModifiers::NONE);
    /// let nav = NavKeys::default();
    /// assert_eq!(nav.apply(&k(KeyCode::Down), 0, 0, 1), None);
    /// assert!(nav.handles(&k(KeyCode::Down)));
    /// assert!(!nav.handles(&k(KeyCode::Char('x'))));
    /// ```
    #[must_use]
    pub fn handles(&self, key: &KeyEvent) -> bool {
        self.apply(key, 0, 1, 1).is_some()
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
    fn window_is_public_range_math() {
        let s = Scroll::default();
        let body = Rect::new(0, 2, 10, 4);
        assert_eq!(s.window(body, 1, 100, 0), 0..4);
        assert_eq!(s.window(body, 1, 100, 9), 6..10);
        // Stays put while the selection moves inside it.
        assert_eq!(s.window(body, 1, 100, 7), 6..10);
        assert_eq!(s.row_at(7), Some((0, 3)));
        assert_eq!(s.window(body, 1, 3, 2), 0..3);
        assert_eq!(s.window(body, 1, 0, 0), 0..0);
        assert_eq!(s.window(Rect::new(0, 0, 10, 0), 1, 5, 0), 0..0);
        s.scroll_by(-10);
        assert_eq!(s.window(body, 2, 50, 40), 0..2);
    }

    #[test]
    fn deferred_scroll_clamps_at_next_render() {
        let s = Scroll::default();
        s.set_view(Rect::new(0, 0, 10, 4), 1);
        assert_eq!(s.follow(0, 10, 4), 0);
        // The content grows to 100 before the next render: the eager form clamps at 6.
        s.scroll_by_deferred(50);
        assert!(s.is_detached());
        assert_eq!(s.offset(), 0);
        assert_eq!(s.follow(0, 100, 4), 50);
        assert_eq!(s.pending(), 0);
        // And shrinks: clamped against the new length.
        s.scroll_by_deferred(10);
        assert_eq!(s.follow(0, 20, 4), 16);
        s.scroll_by_deferred(-100);
        assert_eq!(s.follow(0, 20, 4), 0);
    }

    #[test]
    fn detach_keeps_offset_until_follow_once() {
        let s = Scroll::default();
        assert_eq!(s.follow(9, 20, 4), 6);
        s.detach();
        assert!(s.is_detached());
        assert_eq!(s.follow(0, 20, 4), 6);
        assert_eq!(s.follow(0, 8, 4), 4); // still clamps
        s.follow_once();
        assert_eq!(s.follow(0, 8, 4), 0);
    }

    #[test]
    fn nav_keys_apply_honours_flags() {
        use ratatui::crossterm::event::KeyEvent;
        let k = |c| KeyEvent::new(c, KeyModifiers::NONE);
        let all = NavKeys::all();
        let none = NavKeys::arrows_only();
        assert_eq!(all.apply(&k(KeyCode::Down), 9, 10, 3), Some(9));
        assert_eq!(all.apply(&k(KeyCode::Up), 0, 10, 3), Some(0));
        assert_eq!(all.apply(&k(KeyCode::Char('j')), 2, 10, 3), Some(3));
        assert_eq!(none.apply(&k(KeyCode::Char('j')), 2, 10, 3), None);
        assert_eq!(all.apply(&k(KeyCode::Char('g')), 5, 10, 3), Some(0));
        assert_eq!(all.apply(&k(KeyCode::Char('G')), 5, 10, 3), Some(9));
        assert_eq!(none.apply(&k(KeyCode::Char('G')), 5, 10, 3), None);
        assert_eq!(all.apply(&k(KeyCode::PageUp), 5, 10, 3), Some(2));
        assert_eq!(all.apply(&k(KeyCode::PageDown), 5, 10, 0), Some(6));
        assert_eq!(none.apply(&k(KeyCode::PageDown), 5, 10, 3), None);
        assert_eq!(none.apply(&k(KeyCode::Home), 5, 10, 3), Some(0));
        assert_eq!(none.apply(&k(KeyCode::End), 50, 10, 3), Some(9));
        assert_eq!(all.apply(&k(KeyCode::Enter), 5, 10, 3), None);
        assert_eq!(all.apply(&k(KeyCode::Down), 0, 0, 3), None);
        let ctrl = KeyEvent::new(KeyCode::Down, KeyModifiers::CONTROL);
        assert_eq!(all.apply(&ctrl, 0, 10, 3), None);
        let mut rel = k(KeyCode::Down);
        rel.kind = KeyEventKind::Release;
        assert_eq!(all.apply(&rel, 0, 10, 3), None);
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
