use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::KeyEvent;
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::support::{Nav, Pick, Scroll, nav, pick};
use crate::class::Role;
use crate::events::Mouse;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width, truncate};

/// One list row: a primary label plus optional extras. Build with [`Row::new`].
///
/// Left to right a row is `status`, `label`, `secondary`, with `tail` at the right edge.
/// When the width runs short, `secondary` is cut first, then `label`; `tail` and `status`
/// never are (they are clipped only when the row is narrower than they are).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Row {
    label: String,
    secondary: Option<String>,
    tail: Option<String>,
    status: Option<String>,
}

impl Row {
    /// A row showing `label`.
    pub fn new(label: impl Into<String>) -> Self {
        Self {
            label: label.into(),
            ..Self::default()
        }
    }

    /// Muted text after the label; truncates before the label does.
    #[must_use]
    pub fn secondary(mut self, s: impl Into<String>) -> Self {
        self.secondary = Some(s.into());
        self
    }

    /// Text at the right edge (a count, say) that is never truncated.
    #[must_use]
    pub fn tail(mut self, s: impl Into<String>) -> Self {
        self.tail = Some(s.into());
        self
    }

    /// A status cell before the label, such as `✓` or `✓11`. Any display width; the status
    /// column is as wide as the widest status in the list, so labels stay aligned.
    #[must_use]
    pub fn status(mut self, s: impl Into<String>) -> Self {
        self.status = Some(s.into());
        self
    }
}

/// A selectable list under construction; converts into a [`Node`] with `.into()` or
/// [`List::id`].
pub struct List<M> {
    items: Vec<Row>,
    selected: usize,
    on_select: Rc<dyn Fn(usize) -> M>,
    on_activate: Option<Rc<dyn Fn(usize) -> M>>,
    on_context: Option<ContextFn<M>>,
    scroll: Scroll,
    class: String,
}

/// Right-click hook: row index, then the pointer's screen column and row.
type ContextFn<M> = Rc<dyn Fn(usize, u16, u16) -> M>;

/// A vertical list with one selected row. `j`/`k`/`↓`/`↑` emit `on_select(index)` for the
/// neighbouring row and clamp at the ends (no wrap); the viewport scrolls to keep the
/// selection visible when there are more items than rows. Enter emits
/// [`on_activate`](List::on_activate) if set.
///
/// Mouse: a left click on a row emits `on_select(row)` (the scroll offset is accounted for);
/// a left click on the already-selected row emits `on_activate` instead, if set. The wheel
/// moves the selection by one like `j`/`k`. A right click selects the row too; open a
/// context menu from [`App::mouse`](crate::App::mouse) or an ancestor's
/// [`Node::on_mouse`](crate::Node::on_mouse).
///
/// The node only joins the focus ring once it has an id. The selected row is marked `›`,
/// bold and highlighted, and reversed while the list has focus.
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// let n: Node<usize> = list(vec!["a".into(), "b".into(), "c".into()], 1, |i| i).id("files");
/// assert_eq!(render_to_string(&n, 6, 2).unwrap(), "  a\n› b");
/// ```
pub fn list<M: 'static>(
    items: Vec<String>,
    selected: usize,
    on_select: impl Fn(usize) -> M + 'static,
) -> List<M> {
    list_rows(
        items.into_iter().map(Row::new).collect(),
        selected,
        on_select,
    )
}

/// Like [`list`], with rows that carry a status cell, muted secondary text and a tail.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Row, list_rows};
///
/// let rows = vec![
///     Row::new("api").secondary("crates/api").status("✓11").tail("(3)"),
///     Row::new("web").status("✗2").tail("(12)"),
/// ];
/// let n: Node<usize> = list_rows(rows, 0, |i| i).id("pkgs").into();
/// assert_eq!(render_to_string(&n, 20, 2).unwrap(), "› ✓11 api crate… (3)\n  ✗2  web       (12)");
/// ```
pub fn list_rows<M: 'static>(
    items: Vec<Row>,
    selected: usize,
    on_select: impl Fn(usize) -> M + 'static,
) -> List<M> {
    List {
        items,
        selected,
        on_select: Rc::new(on_select),
        on_activate: None,
        on_context: None,
        scroll: Scroll::default(),
        class: String::new(),
    }
}

impl<M> List<M> {
    /// Emits `f(selected)` when Enter is pressed.
    #[must_use]
    pub fn on_activate(mut self, f: impl Fn(usize) -> M + 'static) -> Self {
        self.on_activate = Some(Rc::new(f));
        self
    }

    /// Emits `f(row, column, screen_row)` on a right click over a row, instead of only
    /// selecting it: store the position and the row's kind, then show a
    /// [`context_menu`](super::context_menu) at it with entries for that kind.
    #[must_use]
    pub fn on_context(mut self, f: impl Fn(usize, u16, u16) -> M + 'static) -> Self {
        self.on_context = Some(Rc::new(f));
        self
    }

    /// Keeps the scroll window in `scroll` (see [`Scroll`]).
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

impl<M: 'static> From<List<M>> for Node<M> {
    fn from(l: List<M>) -> Self {
        let class = l.class.trim().to_owned();
        Node::leaf(
            &class,
            ListW {
                items: l.items,
                selected: l.selected,
                on_select: l.on_select,
                on_activate: l.on_activate,
                on_context: l.on_context,
                scroll: l.scroll,
            },
        )
    }
}

struct ListW<M> {
    items: Vec<Row>,
    selected: usize,
    on_select: Rc<dyn Fn(usize) -> M>,
    on_activate: Option<Rc<dyn Fn(usize) -> M>>,
    on_context: Option<ContextFn<M>>,
    scroll: Scroll,
}

impl<M> Widget<M> for ListW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let len = self.items.len();
        if len == 0 {
            return;
        }
        let sel = self.selected.min(len - 1);
        let rows = usize::from(area.height);
        let off = self.scroll.follow(sel, len, rows);
        self.scroll.set_view(area, 1);
        let base = cx.style();
        let status_w = self
            .items
            .iter()
            .filter_map(|r| r.status.as_deref())
            .map(str_width)
            .max()
            .unwrap_or(0);
        for (row, (i, item)) in self
            .items
            .iter()
            .enumerate()
            .skip(off)
            .take(rows)
            .enumerate()
        {
            let y = area.y + u16::try_from(row).unwrap_or(0);
            let mut style = base;
            let prefix = if i == sel {
                style = style
                    .bg(cx.theme.color(Role::Selection))
                    .add_modifier(Modifier::BOLD);
                if cx.state.focused {
                    style = style.add_modifier(Modifier::REVERSED);
                }
                "› "
            } else {
                "  "
            };
            buf.set_style(Rect::new(area.x, y, area.width, 1), style);
            cx.hit_item(Rect::new(area.x, y, area.width, 1), i);
            let right = area.x + area.width;
            let x = put(buf, area.x, right, y, prefix, style);
            let x = if status_w > 0 {
                let st = item.status.as_deref().unwrap_or("");
                let end = put(buf, x, right, y, st, style);
                // Pad to the widest status plus one gap, so labels line up.
                let pad = u16::try_from(status_w + 1 - str_width(st)).unwrap_or(0);
                end.saturating_add(pad).min(right)
            } else {
                x
            };
            // The tail is kept whole at the right edge; the label and secondary share the rest.
            let tail = item.tail.as_deref().unwrap_or("");
            let tail_w = str_width(tail);
            let tail_x = right
                .saturating_sub(u16::try_from(tail_w).unwrap_or(u16::MAX))
                .max(x);
            if tail_w > 0 {
                put(buf, tail_x, right, y, tail, style);
            }
            let room =
                usize::from(tail_x.saturating_sub(x)).saturating_sub(usize::from(tail_w > 0));
            let label_w = str_width(&item.label);
            let end = put(
                buf,
                x,
                x.saturating_add(u16::try_from(room).unwrap_or(0)),
                y,
                &truncate(&item.label, room),
                style,
            );
            if let (Some(sec), true) = (&item.secondary, label_w + 2 < room) {
                let sx = end.saturating_add(1);
                let left = room.saturating_sub(label_w + 1);
                let muted = style.fg(cx.theme.color(Role::Muted));
                put(
                    buf,
                    sx,
                    sx.saturating_add(u16::try_from(left).unwrap_or(0)),
                    y,
                    &truncate(sec, left),
                    muted,
                );
            }
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        let n = match axis {
            Direction::Vertical => self.items.len(),
            Direction::Horizontal => self
                .items
                .iter()
                .map(|r| {
                    let part = |o: &Option<String>| o.as_deref().map_or(0, |s| str_width(s) + 1);
                    2 + part(&r.status) + str_width(&r.label) + part(&r.secondary) + part(&r.tail)
                })
                .max()
                .unwrap_or(0),
        };
        u16::try_from(n).unwrap_or(u16::MAX)
    }

    fn focusable(&self) -> bool {
        true
    }

    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        let rows = usize::from(ev.area.height);
        let row = ev.local().map(|(_, y)| y);
        if let (true, Some(f), Some(y)) = (ev.is_right_click(), &self.on_context, row) {
            let i = ev.item.unwrap_or(self.scroll.offset() + usize::from(y));
            return (i < self.items.len()).then(|| f(i, ev.column, ev.row));
        }
        match pick(
            ev,
            self.items.len(),
            self.selected,
            self.scroll.offset(),
            row,
            rows,
        )? {
            Pick::Select(i) => Some((self.on_select)(i)),
            Pick::Activate(i) => match &self.on_activate {
                Some(f) => Some(f(i)),
                None => Some((self.on_select)(i)),
            },
        }
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        match nav(key, self.items.len(), self.selected)? {
            Nav::Move(i) => Some((self.on_select)(i)),
            Nav::Activate => {
                let sel = self.selected.min(self.items.len() - 1);
                self.on_activate.as_ref().map(|f| f(sel))
            }
        }
    }
}

/// Writes `s` from column `x`, clipped at `limit`; returns the column after it.
fn put(buf: &mut Buffer, x: u16, limit: u16, y: u16, s: &str, style: ratatui::style::Style) -> u16 {
    if x >= limit {
        return x;
    }
    let (end, _) = buf.set_stringn(x, y, s, usize::from(limit - x), style);
    end
}
