use std::cell::Cell as StdCell;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent};
use ratatui::layout::{Direction, Rect};
use ratatui::style::{Modifier, Style};

use super::rows::RowLook;
use super::runs::{Run, draw_runs};
use super::support::{Nav, NavKeys, Scroll, nav, plain, pressed};
use super::table::{Col, column_widths};
use crate::class::Role;
use crate::events::Mouse;
use crate::layout::RenderCx;
use crate::node::{Node, Widget};
use crate::theme::Theme;

/// One table cell: styled runs.
#[derive(Debug, Clone, Default)]
pub struct Cell(Vec<Run>);

impl From<&str> for Cell {
    fn from(s: &str) -> Self {
        Self(vec![Run::new(s)])
    }
}
impl From<String> for Cell {
    fn from(s: String) -> Self {
        Self(vec![Run::new(s)])
    }
}
impl From<Run> for Cell {
    fn from(r: Run) -> Self {
        Self(vec![r])
    }
}
impl From<Vec<Run>> for Cell {
    fn from(r: Vec<Run>) -> Self {
        Self(r)
    }
}

type RowFn = Rc<dyn Fn(usize) -> Vec<Cell>>;

/// Right-click hook: row index, then the pointer's screen column and row.
type ContextFn<M> = Rc<dyn Fn(usize, u16, u16) -> M>;

/// A windowed list or table under construction; converts into a [`Node`] with `.into()` or
/// [`VList::id`].
///
/// `VList` is also a [`Widget`]: an app widget can hold one and call its `render`, `on_key`
/// and `on_mouse` from its own (row hits then belong to the app widget's node).
pub struct VList<M> {
    len: usize,
    selected: usize,
    row: RowFn,
    header: Option<(Vec<String>, Vec<Col>)>,
    on_select: Rc<dyn Fn(usize) -> M>,
    on_activate: Option<Rc<dyn Fn(usize) -> M>>,
    on_context: Option<ContextFn<M>>,
    scroll: Scroll,
    class: String,
    look: RowLook,
    keys: NavKeys,
    /// Body items at the last render, for page keys.
    rows: StdCell<usize>,
}

/// A windowed list of `len` rows. `row(i)` is called only for the rows on screen, so a
/// hundred thousand rows cost the same as twenty. Row 0's first cell is the label; extra cells
/// are ignored (use [`vtable`] for columns). Keys and selection rules match [`list`](super::list),
/// plus `Home`/`End`/`PageUp`/`PageDown`; the viewport keeps the selection in view (pass a
/// [`Scroll`] to keep it between frames).
///
/// Mouse: a left click selects the row (a second click on the selected row activates it); the
/// wheel scrolls the view by three rows without moving the selection until a key does; a
/// right click selects, or calls [`on_context`](VList::on_context) when set. Rows can be drawn
/// by [`paint`](VList::paint) and be taller than one line ([`row_height`](VList::row_height)).
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Run, vlist};
///
/// let n: Node<usize> = vlist(100_000, 99_999, |i| i, |i| vec![format!("row {i}").into()]).id("v");
/// assert_eq!(render_to_string(&n, 12, 2).unwrap(), "  row 99998\n› row 99999");
/// ```
pub fn vlist<M: 'static>(
    len: usize,
    selected: usize,
    on_select: impl Fn(usize) -> M + 'static,
    row: impl Fn(usize) -> Vec<Cell> + 'static,
) -> VList<M> {
    VList {
        len,
        selected,
        row: Rc::new(row),
        header: None,
        on_select: Rc::new(on_select),
        on_activate: None,
        on_context: None,
        scroll: Scroll::default(),
        class: String::new(),
        look: RowLook::default(),
        keys: NavKeys::default(),
        rows: StdCell::new(1),
    }
}

/// A windowed table: a sticky `header`, `len` body rows, one cell per column from `row(i)`.
/// Column widths work as in [`table`](super::table); cells are styled runs and truncate with
/// `…`.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Col, Run, vtable};
///
/// let n: Node<usize> = vtable(
///     &["Name", "Δ"],
///     &[Col::Grow(1), Col::Fixed(3)],
///     50_000,
///     2,
///     |i| i,
///     |i| vec![format!("file{i}").into(), Run::new("+1").fg(Role::Success).into()],
/// )
/// .id("t");
/// assert_eq!(
///     render_to_string(&n, 12, 4).unwrap(),
///     "Name     Δ\nfile0    +1\nfile1    +1\nfile2    +1"
/// );
/// ```
pub fn vtable<M: 'static>(
    header: &[&str],
    widths: &[Col],
    len: usize,
    selected: usize,
    on_select: impl Fn(usize) -> M + 'static,
    row: impl Fn(usize) -> Vec<Cell> + 'static,
) -> VList<M> {
    let mut v = vlist(len, selected, on_select, row);
    v.header = Some((
        header.iter().map(|h| (*h).to_owned()).collect(),
        widths.to_vec(),
    ));
    v
}

impl<M> VList<M> {
    /// Emits `f(selected_row)` when Enter is pressed, or on a left click on the selected row.
    #[must_use]
    pub fn on_activate(mut self, f: impl Fn(usize) -> M + 'static) -> Self {
        self.on_activate = Some(Rc::new(f));
        self
    }

    /// Emits `f(row, column, screen_row)` on a right click over a row instead of only
    /// selecting it: store the position and the row's kind, then show a
    /// [`context_menu`](super::context_menu) there.
    #[must_use]
    pub fn on_context(mut self, f: impl Fn(usize, u16, u16) -> M + 'static) -> Self {
        self.on_context = Some(Rc::new(f));
        self
    }

    /// Draws each body row with `f(index, area, buf, cx, selected)` instead of the cells from
    /// `row(i)` (which is then never called for body rows). `area` is the row's rect after the
    /// marker column, [`row_height`](Self::row_height) lines tall; its background is already
    /// filled with the row style (selection included), so paint only what differs. `f` runs
    /// for the visible rows only.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::vlist;
    ///
    /// let n: Node<usize> = vlist(1000, 1, |i| i, |_| vec![])
    ///     .row_height(2)
    ///     .paint(|i, area, buf, _cx, _sel| {
    ///         buf.set_string(area.x, area.y, format!("#{i}"), ratatui::style::Style::new());
    ///         buf.set_string(area.x, area.y + 1, "  detail", ratatui::style::Style::new());
    ///     })
    ///     .id("v");
    /// assert_eq!(render_to_string(&n, 10, 4).unwrap(), "  #0\n    detail\n› #1\n    detail");
    /// ```
    #[must_use]
    pub fn paint(
        mut self,
        f: impl Fn(usize, Rect, &mut Buffer, &RenderCx<'_>, bool) + 'static,
    ) -> Self {
        self.look.paint = Some(Rc::new(f));
        self
    }

    /// Makes every item `h` lines tall (at least 1). The visible count, `PageUp`/`PageDown`
    /// and the mouse all work in items. Without a [`paint`](Self::paint) closure the cells
    /// draw on the first line of the row.
    #[must_use]
    pub fn row_height(mut self, h: u16) -> Self {
        self.look.height = h.max(1);
        self
    }

    /// The marker drawn before the selected row; unselected rows get blanks of the same
    /// width. `""` removes the marker column. Defaults to `"› "` for a list and none for a
    /// table; in a table a marker comes before the first column.
    #[must_use]
    pub fn marker(mut self, m: &str) -> Self {
        self.look.marker = Some(m.to_owned());
        self
    }

    /// Styles the selected row with `class` (a class string such as `"bg-accent fg-accent_fg"`)
    /// instead of the default highlight. An invalid class keeps the default.
    #[must_use]
    pub fn selection_class(mut self, class: &str) -> Self {
        self.look.set_selection(class);
        self
    }

    /// Like [`selection_class`](Self::selection_class), with one class while the list has
    /// focus and another while it does not. An invalid `unfocused` falls back to `focused`,
    /// an invalid `focused` to the default highlight.
    #[must_use]
    pub fn selection_classes(mut self, focused: &str, unfocused: &str) -> Self {
        self.look.set_selection_by_focus(focused, unfocused);
        self
    }

    /// The selection class used instead when the terminal has no colour
    /// ([`ColorDepth::None`](crate::theme::ColorDepth::None), e.g. `NO_COLOR`), whatever the
    /// focus: `"reverse"` keeps a colour theme's selection plain and still marks the row in
    /// monochrome. `focus:` variants work. An invalid class is ignored.
    #[must_use]
    pub fn selection_mono(mut self, class: &str) -> Self {
        self.look.set_selection_mono(class);
        self
    }

    /// Which optional navigation keys to handle ([`NavKeys::arrows_only`] for a list under a
    /// text field; `jump` adds `g`/`G`).
    #[must_use]
    pub fn nav_keys(mut self, keys: NavKeys) -> Self {
        self.keys = keys;
        self
    }

    /// Keeps the scroll window in `scroll`.
    #[must_use]
    pub fn scroll(mut self, scroll: &Scroll) -> Self {
        self.scroll = scroll.clone();
        self
    }

    /// Appends classes.
    #[must_use]
    pub fn class(mut self, class: &str) -> Self {
        self.class.push(' ');
        self.class.push_str(class);
        self
    }

    /// Builds the node with focus id `id`.
    pub fn id(self, id: &str) -> Node<M>
    where
        M: 'static,
    {
        Node::from(self).id(id)
    }
}

impl<M: 'static> From<VList<M>> for Node<M> {
    fn from(v: VList<M>) -> Self {
        let class = format!("grow scroll-y {}", v.class);
        Node::leaf(class.trim(), v)
    }
}

impl<M> VList<M> {
    /// The marker string a table or list draws by default.
    fn default_marker(&self) -> &'static str {
        if self.header.is_some() { "" } else { "› " }
    }

    /// Draws `cells` on line `y` from `x`, `w` wide: one label for a list, columns for a table.
    #[allow(clippy::too_many_arguments)]
    fn draw_cells(
        &self,
        buf: &mut Buffer,
        x: u16,
        y: u16,
        w: u16,
        cells: &[Cell],
        style: Style,
        theme: &Theme,
    ) {
        match &self.header {
            None => {
                if let Some(c) = cells.first() {
                    draw_runs(buf, x, y, &c.0, usize::from(w), style, theme);
                }
            }
            Some((h, widths)) => {
                let ws = column_widths(widths, h.len(), w);
                let mut x = x;
                for (c, cw) in cells.iter().zip(&ws) {
                    if *cw > 0 {
                        draw_runs(buf, x, y, &c.0, usize::from(*cw), style, theme);
                    }
                    x = x.saturating_add(*cw).saturating_add(1);
                }
            }
        }
    }

    /// The item under the pointer: the recorded item hit, else the row computed from the
    /// pointer (header and rows past the end give `None`).
    fn index_at(&self, ev: &Mouse) -> Option<usize> {
        let i = match ev.item {
            Some(i) => i,
            None => {
                let (_, y) = ev.local()?;
                let y = usize::from(y).checked_sub(usize::from(self.header.is_some()))?;
                self.scroll.offset() + y / usize::from(self.look.height.max(1))
            }
        };
        (i < self.len).then_some(i)
    }
}

impl<M> Widget<M> for VList<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let look = &self.look;
        let h = look.height.max(1);
        let mw = look.marker_width(self.default_marker());
        let inner_w = area.width.saturating_sub(mw);
        let base = cx.style();
        let mut top = area.y;
        let mut body_h = area.height;
        if let Some((hd, _)) = &self.header {
            let head = base
                .bg(cx.theme.color(Role::Surface2))
                .add_modifier(Modifier::BOLD);
            let cells: Vec<Cell> = hd.iter().map(|s| Cell::from(s.as_str())).collect();
            buf.set_style(Rect::new(area.x, top, area.width, 1), head);
            self.draw_cells(
                buf,
                area.x.saturating_add(mw),
                top,
                inner_w,
                &cells,
                head,
                cx.theme,
            );
            top = top.saturating_add(1);
            body_h = body_h.saturating_sub(1);
        }
        let body = Rect::new(area.x, top, area.width, body_h);
        let visible = usize::from(body_h / h);
        self.rows.set(visible.max(1));
        self.scroll.set_view(body, h);
        if self.len == 0 || visible == 0 {
            return;
        }
        let sel = self.selected.min(self.len - 1);
        let off = self.scroll.follow(sel, self.len, visible);
        let marker = look.marker(self.default_marker());
        for r in 0..visible.min(self.len - off) {
            let i = off + r;
            let y = top.saturating_add(u16::try_from(r).unwrap_or(0).saturating_mul(h));
            let rect = Rect::new(area.x, y, area.width, h);
            let style = look.row_style(cx, i == sel);
            buf.set_style(rect, style);
            cx.hit_item(rect, i);
            if mw > 0 {
                let blank = " ".repeat(usize::from(mw));
                let m = if i == sel { marker } else { blank.as_str() };
                buf.set_stringn(area.x, y, m, usize::from(mw), style);
            }
            let x = area.x.saturating_add(mw);
            match &look.paint {
                Some(p) => p(i, Rect::new(x, y, inner_w, h), buf, cx, i == sel),
                None => self.draw_cells(buf, x, y, inner_w, &(self.row)(i), style, cx.theme),
            }
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => {
                let n = self.len * usize::from(self.look.height.max(1))
                    + usize::from(self.header.is_some());
                u16::try_from(n).unwrap_or(u16::MAX)
            }
            Direction::Horizontal => 0,
        }
    }

    fn focusable(&self) -> bool {
        true
    }

    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        let len = self.len;
        if len == 0 {
            return None;
        }
        let sel = self.selected.min(len - 1);
        if let Some(w) = ev.wheel() {
            self.scroll.scroll_by(isize::from(w) * 3);
            // Re-emit the unchanged selection so the runtime redraws at the new offset.
            return Some((self.on_select)(sel));
        }
        if !(ev.is_click() || ev.is_right_click()) {
            return None;
        }
        let i = self.index_at(ev)?;
        if let (true, Some(f)) = (ev.is_right_click(), &self.on_context) {
            return Some(f(i, ev.column, ev.row));
        }
        if ev.is_click() && i == sel {
            return match &self.on_activate {
                Some(f) => Some(f(i)),
                None => Some((self.on_select)(i)),
            };
        }
        Some((self.on_select)(i))
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        let len = self.len;
        if len == 0 || !pressed(key) || !plain(key) {
            return None;
        }
        let sel = self.selected.min(len - 1);
        let page = self.rows.get().max(1);
        let to = match key.code {
            KeyCode::Char('j' | 'k') if !self.keys.vim => return None,
            KeyCode::Char('g') if self.keys.jump => 0,
            KeyCode::Char('G') if self.keys.jump => len - 1,
            KeyCode::Home => 0,
            KeyCode::End => len - 1,
            KeyCode::PageUp => sel.saturating_sub(page),
            KeyCode::PageDown => (sel + page).min(len - 1),
            _ => {
                return match nav(key, len, sel)? {
                    Nav::Move(i) => {
                        self.scroll.follow_once();
                        Some((self.on_select)(i))
                    }
                    Nav::Activate => self.on_activate.as_ref().map(|f| f(sel)),
                };
            }
        };
        self.scroll.follow_once();
        Some((self.on_select)(to))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;
    use ratatui::crossterm::event::{KeyEventKind, KeyModifiers, MouseButton, MouseEventKind};
    use std::cell::RefCell;

    fn key(code: KeyCode) -> KeyEvent {
        KeyEvent::new_with_kind(code, KeyModifiers::NONE, KeyEventKind::Press)
    }

    #[test]
    fn only_visible_rows_are_built() {
        let calls = Rc::new(RefCell::new(Vec::new()));
        let c = calls.clone();
        let n: Node<usize> = vlist(
            5000,
            2500,
            |i| i,
            move |i| {
                c.borrow_mut().push(i);
                vec![format!("r{i}").into()]
            },
        )
        .id("v");
        let s = render_to_string(&n, 8, 4).unwrap();
        assert_eq!(calls.borrow().len(), 4);
        assert!(s.contains("› r2500"), "{s}");
    }

    #[test]
    fn scroll_keeps_selection_in_view() {
        let sc = Scroll::default();
        let build = |sel| -> Node<usize> {
            vlist(100, sel, |i| i, |i| vec![format!("r{i}").into()])
                .scroll(&sc)
                .id("v")
        };
        render_to_string(&build(0), 8, 3).unwrap();
        render_to_string(&build(2), 8, 3).unwrap();
        assert_eq!(sc.offset(), 0);
        render_to_string(&build(3), 8, 3).unwrap();
        assert_eq!(sc.offset(), 1);
        render_to_string(&build(99), 8, 3).unwrap();
        assert_eq!(sc.offset(), 97);
    }

    #[test]
    fn keys_clamp_and_page() {
        let n: Node<usize> = vlist(30, 5, |i| i, |i| vec![format!("r{i}").into()]).id("v");
        render_to_string(&n, 8, 6).unwrap();
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(6));
        assert_eq!(n.on_key(&key(KeyCode::PageDown)), Some(11));
        assert_eq!(n.on_key(&key(KeyCode::PageUp)), Some(0));
        assert_eq!(n.on_key(&key(KeyCode::End)), Some(29));
        assert_eq!(n.on_key(&key(KeyCode::Home)), Some(0));
        let e: Node<usize> = vlist(0, 0, |i| i, |_| vec![]).id("v");
        assert_eq!(e.on_key(&key(KeyCode::Down)), None);
    }

    #[test]
    fn table_header_sticks_and_cells_are_styled() {
        let n: Node<usize> = vtable(
            &["A", "B"],
            &[Col::Fixed(4), Col::Grow(1)],
            1000,
            500,
            |i| i,
            |i| {
                vec![
                    format!("{i}").into(),
                    Run::new("ok").fg(Role::Success).into(),
                ]
            },
        )
        .id("t");
        let area = Rect::new(0, 0, 10, 3);
        let mut buf = Buffer::empty(area);
        let t = Theme::default();
        crate::layout::render(&n, area, &mut buf, &t, None).unwrap();
        let s = crate::testing::render_to_string(&n, 10, 3).unwrap();
        assert!(s.starts_with("A    B"), "{s}");
        assert!(s.contains("500"), "{s}");
        assert_eq!(buf[(5, 2)].fg, t.color(Role::Success));
    }

    fn buf_of(n: &Node<usize>, w: u16, h: u16) -> Buffer {
        let area = Rect::new(0, 0, w, h);
        let mut buf = Buffer::empty(area);
        crate::layout::render(n, area, &mut buf, &Theme::default(), None).unwrap();
        buf
    }

    fn mouse(kind: MouseEventKind, x: u16, y: u16, area: Rect) -> Mouse {
        Mouse::new(kind, x, y, area)
    }

    const LEFT: MouseEventKind = MouseEventKind::Down(MouseButton::Left);
    const RIGHT: MouseEventKind = MouseEventKind::Down(MouseButton::Right);

    #[test]
    fn painter_runs_for_visible_rows_only_with_area_and_flag() {
        let calls = Rc::new(RefCell::new(Vec::new()));
        let rows = Rc::new(RefCell::new(0usize));
        let (c, r) = (calls.clone(), rows.clone());
        let n: Node<usize> = vlist(
            1000,
            1,
            |i| i,
            move |_| {
                *r.borrow_mut() += 1;
                vec![]
            },
        )
        .paint(move |i, area, buf, _cx, sel| {
            c.borrow_mut().push((i, area, sel));
            buf.set_string(area.x, area.y, format!("p{i}"), Style::new());
        })
        .id("v");
        let s = render_to_string(&n, 8, 3).unwrap();
        assert_eq!(s, "  p0\n› p1\n  p2");
        assert_eq!(*rows.borrow(), 0, "row() must not run with a painter");
        assert_eq!(
            *calls.borrow(),
            vec![
                (0, Rect::new(2, 0, 6, 1), false),
                (1, Rect::new(2, 1, 6, 1), true),
                (2, Rect::new(2, 2, 6, 1), false),
            ]
        );
    }

    #[test]
    fn row_height_two_layout_paging_and_row_at() {
        let sc = Scroll::default();
        let build = |sel| -> Node<usize> {
            vlist(20, sel, |i| i, |i| vec![format!("r{i}").into()])
                .row_height(2)
                .scroll(&sc)
                .id("v")
        };
        let n = build(0);
        let s = render_to_string(&n, 8, 7).unwrap();
        // 7 lines / 2 = 3 items; cells on the first line of each row.
        assert_eq!(s, "› r0\n\n  r1\n\n  r2");
        assert_eq!(sc.row_at(1), Some((0, 2)));
        assert_eq!(sc.row_at(3), None);
        // Page keys move by whole items.
        assert_eq!(n.on_key(&key(KeyCode::PageDown)), Some(3));
        render_to_string(&build(5), 8, 7).unwrap();
        assert_eq!(sc.offset(), 3);
        assert_eq!(sc.row_at(3), Some((0, 0)));
    }

    #[test]
    fn marker_variants() {
        let mk = |m: &str| -> Node<usize> {
            vlist(2, 1, |i| i, |i| vec![format!("r{i}").into()])
                .marker(m)
                .id("v")
        };
        assert_eq!(render_to_string(&mk(""), 6, 2).unwrap(), "r0\nr1");
        assert_eq!(
            render_to_string(&mk(">>> "), 8, 2).unwrap(),
            "    r0\n>>> r1"
        );
        let t: Node<usize> = vtable(
            &["A"],
            &[Col::Grow(1)],
            2,
            0,
            |i| i,
            |i| vec![format!("r{i}").into()],
        )
        .marker("> ")
        .id("t");
        assert_eq!(render_to_string(&t, 6, 3).unwrap(), "  A\n> r0\n  r1");
    }

    #[test]
    fn selection_class_styles_the_selected_row() {
        let n: Node<usize> = vlist(2, 1, |i| i, |i| vec![format!("r{i}").into()])
            .selection_class("bg-danger")
            .id("v");
        let b = buf_of(&n, 6, 2);
        let t = Theme::default();
        assert_eq!(b[(3, 1)].bg, t.color(Role::Danger));
        assert_ne!(b[(3, 0)].bg, t.color(Role::Danger));
    }

    #[test]
    fn mouse_click_activate_context_and_header() {
        let n: Node<usize> = vlist(10, 2, |i| i + 100, |i| vec![format!("r{i}").into()])
            .on_activate(|i| i + 200)
            .on_context(|i, c, r| i * 1000 + usize::from(c) * 10 + usize::from(r))
            .id("v");
        render_to_string(&n, 8, 5).unwrap();
        let a = Rect::new(0, 0, 8, 5);
        assert_eq!(n.handle_mouse(&mouse(LEFT, 1, 4, a)), Some(104));
        assert_eq!(n.handle_mouse(&mouse(LEFT, 1, 2, a)), Some(202));
        assert_eq!(n.handle_mouse(&mouse(RIGHT, 3, 1, a)), Some(1031));
        // An item hit wins over the computed row.
        let m = mouse(LEFT, 1, 0, a).with_item(Some(7));
        assert_eq!(n.handle_mouse(&m), Some(107));
        // Past the end: nothing.
        let m = mouse(LEFT, 1, 0, a).with_item(Some(99));
        assert_eq!(n.handle_mouse(&m), None);
        // A click without on_activate on the selected row re-selects it.
        let p: Node<usize> = vlist(10, 2, |i| i, |_| vec![]).id("v");
        render_to_string(&p, 8, 5).unwrap();
        assert_eq!(p.handle_mouse(&mouse(LEFT, 1, 2, a)), Some(2));
        assert_eq!(p.handle_mouse(&mouse(RIGHT, 1, 3, a)), Some(3));
        // A table's header row is not an item.
        let t: Node<usize> = vtable(&["A"], &[Col::Grow(1)], 5, 0, |i| i, |_| vec![]).id("t");
        render_to_string(&t, 8, 4).unwrap();
        assert_eq!(
            t.handle_mouse(&mouse(LEFT, 1, 0, Rect::new(0, 0, 8, 4))),
            None
        );
        assert_eq!(
            t.handle_mouse(&mouse(LEFT, 1, 2, Rect::new(0, 0, 8, 4))),
            Some(1)
        );
    }

    #[test]
    fn mouse_with_tall_rows_maps_lines_to_items() {
        let sc = Scroll::default();
        let n: Node<usize> = vlist(10, 0, |i| i, |_| vec![])
            .row_height(2)
            .scroll(&sc)
            .id("v");
        render_to_string(&n, 8, 6).unwrap();
        let a = Rect::new(0, 0, 8, 6);
        assert_eq!(n.handle_mouse(&mouse(RIGHT, 1, 3, a)), Some(1));
        assert_eq!(n.handle_mouse(&mouse(RIGHT, 1, 5, a)), Some(2));
    }

    #[test]
    fn wheel_scrolls_without_moving_selection_until_a_key() {
        let sc = Scroll::default();
        let build = || -> Node<usize> {
            vlist(100, 0, |i| i, |i| vec![format!("r{i}").into()])
                .scroll(&sc)
                .id("v")
        };
        let n = build();
        render_to_string(&n, 8, 4).unwrap();
        let a = Rect::new(0, 0, 8, 4);
        let down = mouse(MouseEventKind::ScrollDown, 1, 1, a);
        // The selection message is re-emitted unchanged.
        assert_eq!(n.handle_mouse(&down), Some(0));
        let s = render_to_string(&build(), 8, 4).unwrap();
        assert_eq!(sc.offset(), 3);
        assert!(s.starts_with("  r3"), "{s}");
        assert!(sc.is_detached());
        // A key re-attaches: the next render snaps back to the selection.
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(1));
        render_to_string(&build(), 8, 4).unwrap();
        assert_eq!(sc.offset(), 0);
        let up = mouse(MouseEventKind::ScrollUp, 1, 1, a);
        assert_eq!(n.handle_mouse(&up), Some(0));
        assert_eq!(sc.offset(), 0);
    }

    /// An app widget that embeds a `VList` and forwards to it.
    struct Wrap(VList<usize>);
    impl Widget<usize> for Wrap {
        fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
            self.0.render(area, buf, cx);
        }
        fn focusable(&self) -> bool {
            true
        }
        fn on_key(&self, key: &KeyEvent) -> Option<usize> {
            self.0.on_key(key)
        }
        fn on_mouse(&self, ev: &Mouse) -> Option<usize> {
            self.0.on_mouse(ev)
        }
    }

    #[test]
    fn vlist_embeds_in_an_app_widget() {
        let v = vlist(5, 1, |i| i, |i| vec![format!("r{i}").into()]);
        let n: Node<usize> = Node::leaf("", Wrap(v)).id("w");
        assert_eq!(render_to_string(&n, 6, 3).unwrap(), "  r0\n› r1\n  r2");
        let area = Rect::new(0, 0, 6, 3);
        let mut buf = Buffer::empty(area);
        let out = crate::layout::render(&n, area, &mut buf, &Theme::default(), None).unwrap();
        let items: Vec<_> = out.hits.iter().filter_map(|h| h.item).collect();
        assert_eq!(items, vec![0, 1, 2]);
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(2));
        assert_eq!(n.handle_mouse(&mouse(LEFT, 1, 2, area)), Some(2));
    }

    #[test]
    fn item_sink_redirects_row_hits() {
        struct Sink(VList<usize>);
        impl Widget<usize> for Sink {
            fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
                let rows = RefCell::new(Vec::new());
                self.0.render(area, buf, &cx.with_item_sink(&rows));
                let rows = rows.into_inner();
                assert_eq!(rows.len(), 3);
                assert_eq!(rows[1], (Rect::new(area.x, area.y + 1, area.width, 1), 1));
            }
        }
        let n: Node<usize> = Node::leaf("", Sink(vlist(9, 0, |i| i, |_| vec![]))).id("s");
        let area = Rect::new(0, 0, 4, 3);
        let mut buf = Buffer::empty(area);
        let out = crate::layout::render(&n, area, &mut buf, &Theme::default(), None).unwrap();
        // Nothing was forwarded, so the runtime's hit map has the node only.
        assert!(out.hits.iter().all(|h| h.item.is_none()));
    }

    #[test]
    fn nav_keys_arrows_only_and_jump() {
        let n: Node<usize> = vlist(10, 4, |i| i, |_| vec![])
            .nav_keys(NavKeys::arrows_only().jump(true))
            .id("v");
        assert_eq!(n.on_key(&key(KeyCode::Char('j'))), None);
        assert_eq!(n.on_key(&key(KeyCode::Char('k'))), None);
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(5));
        assert_eq!(n.on_key(&key(KeyCode::Char('g'))), Some(0));
        let shift_g =
            KeyEvent::new_with_kind(KeyCode::Char('G'), KeyModifiers::SHIFT, KeyEventKind::Press);
        assert_eq!(n.on_key(&shift_g), Some(9));
        // Defaults unchanged: vim on, g free.
        let d: Node<usize> = vlist(10, 4, |i| i, |_| vec![]).id("v");
        assert_eq!(d.on_key(&key(KeyCode::Char('j'))), Some(5));
        assert_eq!(d.on_key(&key(KeyCode::Char('g'))), None);
    }

    #[test]
    fn selection_classes_follow_focus() {
        let n: Node<usize> = vlist(2, 1, |i| i, |i| vec![format!("r{i}").into()])
            .selection_classes("bg-danger", "bg-success")
            .id("v");
        let t = Theme::default();
        let area = Rect::new(0, 0, 6, 2);
        let mut b = Buffer::empty(area);
        crate::layout::render(&n, area, &mut b, &t, Some("v")).unwrap();
        assert_eq!(b[(3, 1)].bg, t.color(Role::Danger));
        let mut b = Buffer::empty(area);
        crate::layout::render(&n, area, &mut b, &t, None).unwrap();
        assert_eq!(b[(3, 1)].bg, t.color(Role::Success));
        assert_ne!(b[(3, 0)].bg, t.color(Role::Success));
    }

    #[test]
    fn selection_mono_applies_only_without_colour() {
        use crate::theme::ColorDepth;
        let n: Node<usize> = vlist(2, 1, |i| i, |i| vec![format!("r{i}").into()])
            .selection_classes("bg-danger", "bg-success")
            .selection_mono("reverse")
            .id("v");
        let area = Rect::new(0, 0, 6, 2);
        let colour = Theme::default();
        let mut b = Buffer::empty(area);
        crate::layout::render(&n, area, &mut b, &colour, Some("v")).unwrap();
        assert_eq!(b[(3, 1)].bg, colour.color(Role::Danger));
        assert!(!b[(3, 1)].modifier.contains(Modifier::REVERSED));
        let mono = colour.quantize(ColorDepth::None);
        for focus in [Some("v"), None] {
            let mut b = Buffer::empty(area);
            crate::layout::render(&n, area, &mut b, &mono, focus).unwrap();
            assert!(b[(3, 1)].modifier.contains(Modifier::REVERSED), "{focus:?}");
            assert!(!b[(3, 0)].modifier.contains(Modifier::REVERSED));
        }
    }
}
