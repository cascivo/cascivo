use std::cell::Cell as StdCell;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent};
use ratatui::layout::{Direction, Rect};
use ratatui::style::{Modifier, Style};

use super::runs::{Run, draw_runs};
use super::support::{Nav, Scroll, nav, plain, pressed};
use super::table::{Col, column_widths};
use crate::class::Role;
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

/// A windowed list or table under construction; converts into a [`Node`] with `.into()` or
/// [`VList::id`].
pub struct VList<M> {
    len: usize,
    selected: usize,
    row: RowFn,
    header: Option<(Vec<String>, Vec<Col>)>,
    on_select: Rc<dyn Fn(usize) -> M>,
    on_activate: Option<Rc<dyn Fn(usize) -> M>>,
    scroll: Scroll,
    class: String,
}

/// A windowed list of `len` rows. `row(i)` is called only for the rows on screen, so a
/// hundred thousand rows cost the same as twenty. Row 0's first cell is the label; extra cells
/// are ignored (use [`vtable`] for columns). Keys and selection rules match [`list`](super::list),
/// plus `Home`/`End`/`PageUp`/`PageDown`; the viewport keeps the selection in view (pass a
/// [`Scroll`] to keep it between frames).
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
        scroll: Scroll::default(),
        class: String::new(),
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
    /// Emits `f(selected_row)` when Enter is pressed.
    #[must_use]
    pub fn on_activate(mut self, f: impl Fn(usize) -> M + 'static) -> Self {
        self.on_activate = Some(Rc::new(f));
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
        Node::leaf(
            class.trim(),
            VListW {
                v,
                rows: StdCell::new(1),
            },
        )
    }
}

struct VListW<M> {
    v: VList<M>,
    /// Body rows at the last render, for page keys.
    rows: StdCell<usize>,
}

impl<M> VListW<M> {
    #[allow(clippy::too_many_arguments)]
    fn draw_row(
        &self,
        buf: &mut Buffer,
        area: Rect,
        y: u16,
        cells: &[Cell],
        style: Style,
        theme: &Theme,
        marker: Option<&str>,
    ) {
        buf.set_style(Rect::new(area.x, y, area.width, 1), style);
        match &self.v.header {
            None => {
                let m = marker.unwrap_or("  ");
                buf.set_stringn(area.x, y, m, 2, style);
                let w = usize::from(area.width).saturating_sub(2);
                if let Some(c) = cells.first() {
                    draw_runs(buf, area.x + 2, y, &c.0, w, style, theme);
                }
            }
            Some((h, widths)) => {
                let ws = column_widths(widths, h.len(), area.width);
                let mut x = area.x;
                for (c, w) in cells.iter().zip(&ws) {
                    if *w > 0 {
                        draw_runs(buf, x, y, &c.0, usize::from(*w), style, theme);
                    }
                    x = x.saturating_add(*w).saturating_add(1);
                }
            }
        }
    }
}

impl<M> Widget<M> for VListW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let mut top = area.y;
        let mut body = usize::from(area.height);
        if let Some((h, widths)) = &self.v.header {
            let head = base
                .bg(cx.theme.color(Role::Surface2))
                .add_modifier(Modifier::BOLD);
            let cells: Vec<Cell> = h.iter().map(|s| Cell::from(s.as_str())).collect();
            self.draw_row(buf, area, top, &cells, head, cx.theme, None);
            let _ = widths;
            top += 1;
            body = body.saturating_sub(1);
        }
        self.rows.set(body.max(1));
        if self.v.len == 0 || body == 0 {
            return;
        }
        let sel = self.v.selected.min(self.v.len - 1);
        let off = self.v.scroll.follow(sel, self.v.len, body);
        for r in 0..body.min(self.v.len - off) {
            let i = off + r;
            let y = top + u16::try_from(r).unwrap_or(0);
            let (style, marker) = if i == sel {
                let mut s = base
                    .bg(cx.theme.color(Role::Selection))
                    .add_modifier(Modifier::BOLD);
                if cx.state.focused {
                    s = s.add_modifier(Modifier::REVERSED);
                }
                (s, Some("› "))
            } else {
                (base, None)
            };
            self.draw_row(buf, area, y, &(self.v.row)(i), style, cx.theme, marker);
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => {
                u16::try_from(self.v.len + usize::from(self.v.header.is_some())).unwrap_or(u16::MAX)
            }
            Direction::Horizontal => 0,
        }
    }

    fn focusable(&self) -> bool {
        true
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        let len = self.v.len;
        if len == 0 || !pressed(key) || !plain(key) {
            return None;
        }
        let sel = self.v.selected.min(len - 1);
        let page = self.rows.get().max(1);
        let to = match key.code {
            KeyCode::Home => 0,
            KeyCode::End => len - 1,
            KeyCode::PageUp => sel.saturating_sub(page),
            KeyCode::PageDown => (sel + page).min(len - 1),
            _ => {
                return match nav(key, len, sel)? {
                    Nav::Move(i) => Some((self.v.on_select)(i)),
                    Nav::Activate => self.v.on_activate.as_ref().map(|f| f(sel)),
                };
            }
        };
        Some((self.v.on_select)(to))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;
    use ratatui::crossterm::event::{KeyEventKind, KeyModifiers};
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
}
