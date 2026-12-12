use std::collections::HashSet;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::rows::RowLook;
use super::support::{Scroll, plain, pressed};
use crate::class::Role;
use crate::events::Mouse;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width, truncate};

/// A node of the data a [`tree`] shows. Build it nested; [`flatten`](TreeNode::flatten) turns
/// it into the visible rows.
#[derive(Debug, Clone)]
pub struct TreeNode {
    /// Stable id; the app keeps the set of expanded ids.
    pub id: String,
    /// Primary text; truncates last.
    pub label: String,
    /// Muted text after the label; truncates first.
    pub secondary: String,
    /// Text that never truncates (a count, a status).
    pub suffix: String,
    /// Child nodes; a node with none is a leaf.
    pub children: Vec<TreeNode>,
}

impl TreeNode {
    /// A leaf with `id` and `label`.
    pub fn new(id: impl Into<String>, label: impl Into<String>) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            secondary: String::new(),
            suffix: String::new(),
            children: Vec::new(),
        }
    }

    /// Sets the muted secondary text.
    #[must_use]
    pub fn secondary(mut self, s: impl Into<String>) -> Self {
        self.secondary = s.into();
        self
    }

    /// Sets the never-truncated suffix.
    #[must_use]
    pub fn suffix(mut self, s: impl Into<String>) -> Self {
        self.suffix = s.into();
        self
    }

    /// Sets the children.
    #[must_use]
    pub fn children(mut self, c: Vec<TreeNode>) -> Self {
        self.children = c;
        self
    }

    /// The visible rows of `roots` in order, descending only into ids in `open`.
    ///
    /// ```
    /// use cascivo_tui::widgets::TreeNode;
    /// use std::collections::HashSet;
    ///
    /// let t = TreeNode::new("a", "a").children(vec![TreeNode::new("b", "b")]);
    /// let open: HashSet<String> = ["a".to_string()].into();
    /// assert_eq!(TreeNode::flatten(&[t.clone()], &open).len(), 2);
    /// assert_eq!(TreeNode::flatten(&[t], &HashSet::new()).len(), 1);
    /// ```
    pub fn flatten(roots: &[TreeNode], open: &HashSet<String>) -> Vec<TreeRow> {
        fn go(n: &TreeNode, depth: usize, open: &HashSet<String>, out: &mut Vec<TreeRow>) {
            let state = if n.children.is_empty() {
                Branch::Leaf
            } else if open.contains(&n.id) {
                Branch::Open
            } else {
                Branch::Closed
            };
            out.push(TreeRow {
                id: n.id.clone(),
                label: n.label.clone(),
                secondary: n.secondary.clone(),
                suffix: n.suffix.clone(),
                depth,
                state,
            });
            if state == Branch::Open {
                for c in &n.children {
                    go(c, depth + 1, open, out);
                }
            }
        }
        let mut out = Vec::new();
        for r in roots {
            go(r, 0, open, &mut out);
        }
        out
    }
}

/// Whether a row can expand.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Branch {
    /// No children.
    Leaf,
    /// Has children, hidden.
    Closed,
    /// Has children, shown.
    Open,
}

/// One visible row of a [`tree`].
#[derive(Debug, Clone)]
pub struct TreeRow {
    /// The node's id.
    pub id: String,
    /// Primary text.
    pub label: String,
    /// Muted text, truncated first.
    pub secondary: String,
    /// Text that never truncates.
    pub suffix: String,
    /// Nesting depth, 0 for roots.
    pub depth: usize,
    /// Expand state.
    pub state: Branch,
}

/// What a key or click asks of a tree built with [`tree_data`].
///
/// Keys: `j`/`k`/`↓`/`↑`/`Home`/`End` give [`Move`](Act::Move); `→`/`l` on a closed branch and
/// `←`/`h` on an open one give [`Fold`](Act::Fold) (flip that row); `→`/`←` otherwise move to
/// the first child or the parent; `Enter` always gives [`Activate`](Act::Activate), so the app
/// decides what Enter means on a header or a leaf. Mouse: a left click on a branch glyph is
/// `Fold`, elsewhere `Move` (or `Activate` on the selected row), a right click is `Context`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum Act {
    /// Select this row.
    Move(usize),
    /// Flip this row's expanded state.
    Fold(usize),
    /// Open / act on this row.
    Activate(usize),
    /// A right click over a row, at this screen position.
    Context {
        /// The row.
        item: usize,
        /// Pointer column on the screen.
        column: u16,
        /// Pointer row on the screen.
        row: u16,
    },
}

/// Rows of a windowed [`tree_data`] tree: only the rows on screen are read.
pub trait TreeData {
    /// Number of visible rows.
    fn len(&self) -> usize;

    /// Row `i` (`i < len()`).
    fn row(&self, i: usize) -> TreeRowRef<'_>;

    /// Whether there are no rows.
    fn is_empty(&self) -> bool {
        self.len() == 0
    }
}

impl<T: TreeData + ?Sized> TreeData for Rc<T> {
    fn len(&self) -> usize {
        (**self).len()
    }
    fn row(&self, i: usize) -> TreeRowRef<'_> {
        (**self).row(i)
    }
}

impl TreeData for [TreeRow] {
    fn len(&self) -> usize {
        <[TreeRow]>::len(self)
    }
    fn row(&self, i: usize) -> TreeRowRef<'_> {
        let r = &self[i];
        TreeRowRef::new(&r.label, r.depth, r.state)
            .secondary(&r.secondary)
            .suffix(&r.suffix)
    }
}

impl TreeData for Vec<TreeRow> {
    fn len(&self) -> usize {
        Vec::len(self)
    }
    fn row(&self, i: usize) -> TreeRowRef<'_> {
        self.as_slice().row(i)
    }
}

/// One row of a [`TreeData`], borrowed. Build with [`TreeRowRef::new`] and the builders.
///
/// Left to right a row is `lead`, `label` (bold for a header), `flag`, `secondary` (muted),
/// `glyphs` (right-aligned), `count` (muted) and `suffix`; count and suffix are never cut. When
/// the width runs short the secondary goes first, then the glyphs, then the flag, then the
/// label truncates.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub struct TreeRowRef<'a> {
    /// Primary text.
    pub label: &'a str,
    /// Nesting depth, 0 for roots.
    pub depth: usize,
    /// Expand state.
    pub state: Branch,
    /// Muted text after the flag; truncated first.
    pub secondary: &'a str,
    /// Text that never truncates, at the right edge.
    pub suffix: &'a str,
    /// A cell before the label, in a role colour.
    pub lead: Option<(&'a str, Role)>,
    /// A cell after the label, in a role colour; dropped after the glyphs.
    pub flag: Option<(&'a str, Role)>,
    /// Right-aligned status glyphs in a role colour; dropped after the secondary.
    pub glyphs: Option<(&'a str, Role)>,
    /// A muted count before the suffix; never cut.
    pub count: Option<usize>,
    /// Draw the label bold (a section header).
    pub header: bool,
}

impl<'a> TreeRowRef<'a> {
    /// A row with `label`, nesting `depth` and expand `state`.
    pub fn new(label: &'a str, depth: usize, state: Branch) -> Self {
        Self {
            label,
            depth,
            state,
            secondary: "",
            suffix: "",
            lead: None,
            flag: None,
            glyphs: None,
            count: None,
            header: false,
        }
    }

    /// Sets the muted secondary text.
    #[must_use]
    pub fn secondary(mut self, s: &'a str) -> Self {
        self.secondary = s;
        self
    }

    /// Sets the never-truncated suffix.
    #[must_use]
    pub fn suffix(mut self, s: &'a str) -> Self {
        self.suffix = s;
        self
    }

    /// Sets the cell before the label.
    #[must_use]
    pub fn lead(mut self, s: &'a str, role: Role) -> Self {
        self.lead = Some((s, role));
        self
    }

    /// Sets the cell after the label.
    #[must_use]
    pub fn flag(mut self, s: &'a str, role: Role) -> Self {
        self.flag = Some((s, role));
        self
    }

    /// Sets the right-aligned status glyphs.
    #[must_use]
    pub fn glyphs(mut self, s: &'a str, role: Role) -> Self {
        self.glyphs = Some((s, role));
        self
    }

    /// Sets the muted count shown before the suffix.
    #[must_use]
    pub fn count(mut self, n: usize) -> Self {
        self.count = Some(n);
        self
    }

    /// Draws the label bold.
    #[must_use]
    pub fn header(mut self, on: bool) -> Self {
        self.header = on;
        self
    }
}

/// How a tree turns an [`Act`] into a message.
enum Handler<M> {
    /// The classic `tree` callbacks.
    Legacy {
        on_select: Rc<dyn Fn(usize) -> M>,
        on_toggle: Rc<dyn Fn(usize) -> M>,
        on_activate: Option<Rc<dyn Fn(usize) -> M>>,
    },
    /// `tree_data`: the app gets the [`Act`] as is.
    Act(Rc<dyn Fn(Act) -> M>),
}

/// A tree under construction; converts into a [`Node`] with `.into()` or [`Tree::id`].
pub struct Tree<M> {
    data: Box<dyn TreeData>,
    selected: usize,
    handler: Handler<M>,
    scroll: Scroll,
    class: String,
    look: RowLook,
}

/// An expandable tree over the visible `rows` (see [`TreeNode::flatten`]); the app owns the
/// expanded set and the selection.
///
/// Keys: `j`/`k`/`↓`/`↑` move; `→`/`l` expands a closed branch, or moves to its first child
/// when open; `←`/`h` collapses an open branch, or moves to the parent; `Enter` emits
/// [`on_activate`](Tree::on_activate) if set, else toggles a branch; `Home`/`End` jump.
/// `on_toggle(i)` means "flip row `i`'s expanded state".
///
/// Mouse: a left click on a branch's `▸`/`▾` toggles it, elsewhere it selects (a click on the
/// selected row is Enter); the wheel scrolls three rows without moving the selection; a right
/// click selects. For richer rows, a painter and the full mouse vocabulary use [`tree_data`].
///
/// Rows show `▾`/`▸` for branches, indent two cells per level, and keep the selection in view.
/// The suffix is drawn last and never cut; the secondary text is cut before the label.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{TreeNode, tree};
/// use std::collections::HashSet;
///
/// let roots = vec![TreeNode::new("src", "src").suffix("2").children(vec![TreeNode::new("m", "main.rs")])];
/// let open: HashSet<String> = ["src".to_string()].into();
/// let rows = TreeNode::flatten(&roots, &open);
/// let n: Node<usize> = tree(rows, 1, |i| i, |i| i).id("t");
/// assert_eq!(render_to_string(&n, 14, 2).unwrap(), "  ▾ src      2\n›     main.rs");
/// ```
pub fn tree<M: 'static>(
    rows: Vec<TreeRow>,
    selected: usize,
    on_select: impl Fn(usize) -> M + 'static,
    on_toggle: impl Fn(usize) -> M + 'static,
) -> Tree<M> {
    Tree {
        data: Box::new(rows),
        selected,
        handler: Handler::Legacy {
            on_select: Rc::new(on_select),
            on_toggle: Rc::new(on_toggle),
            on_activate: None,
        },
        scroll: Scroll::default(),
        class: String::new(),
        look: RowLook::default(),
    }
}

/// A windowed tree over any [`TreeData`]: `data.row(i)` is called only for the rows on screen
/// (plus a backward scan for the parent on `h`/`←`), so a hundred thousand rows cost the same
/// as twenty. Every key and click reaches the app as an [`Act`].
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Act, Branch, TreeData, TreeRowRef, tree_data};
///
/// struct Files;
/// impl TreeData for Files {
///     fn len(&self) -> usize { 2 }
///     fn row(&self, i: usize) -> TreeRowRef<'_> {
///         match i {
///             0 => TreeRowRef::new("src", 0, Branch::Open).count(1),
///             _ => TreeRowRef::new("main.rs", 1, Branch::Leaf).flag("M", Role::Warning),
///         }
///     }
/// }
/// let n: Node<Act> = tree_data(Files, 1, |a| a).id("t");
/// assert_eq!(render_to_string(&n, 16, 2).unwrap(), "  ▾ src        1\n›     main.rs M");
/// ```
pub fn tree_data<M: 'static>(
    data: impl TreeData + 'static,
    selected: usize,
    on_act: impl Fn(Act) -> M + 'static,
) -> Tree<M> {
    Tree {
        data: Box::new(data),
        selected,
        handler: Handler::Act(Rc::new(on_act)),
        scroll: Scroll::default(),
        class: String::new(),
        look: RowLook::default(),
    }
}

impl<M> Tree<M> {
    /// Emits `f(row)` on Enter instead of toggling. Has no effect on a [`tree_data`] tree,
    /// which always emits [`Act::Activate`].
    #[must_use]
    pub fn on_activate(mut self, f: impl Fn(usize) -> M + 'static) -> Self {
        if let Handler::Legacy { on_activate, .. } = &mut self.handler {
            *on_activate = Some(Rc::new(f));
        }
        self
    }

    /// Draws the part of each row after the marker, indent and branch glyph with
    /// `f(index, area, buf, cx, selected)` instead of the built-in label and extras. `area` is
    /// [`row_height`](Self::row_height) lines tall and its background is already filled with
    /// the row style. `f` runs for the visible rows only.
    #[must_use]
    pub fn paint(
        mut self,
        f: impl Fn(usize, Rect, &mut Buffer, &RenderCx<'_>, bool) + 'static,
    ) -> Self {
        self.look.paint = Some(Rc::new(f));
        self
    }

    /// Makes every row `h` lines tall (at least 1); the built-in layout draws on the first
    /// line.
    #[must_use]
    pub fn row_height(mut self, h: u16) -> Self {
        self.look.height = h.max(1);
        self
    }

    /// The marker before the selected row (default `"› "`); unselected rows get blanks of the
    /// same width, `""` removes the column.
    #[must_use]
    pub fn marker(mut self, m: &str) -> Self {
        self.look.marker = Some(m.to_owned());
        self
    }

    /// Styles the selected row with `class` instead of the default highlight. An invalid
    /// class keeps the default.
    #[must_use]
    pub fn selection_class(mut self, class: &str) -> Self {
        self.look.set_selection(class);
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

impl<M: 'static> From<Tree<M>> for Node<M> {
    fn from(t: Tree<M>) -> Self {
        let class = format!("grow scroll-y {}", t.class);
        Node::leaf(class.trim(), TreeW { t })
    }
}

struct TreeW<M> {
    t: Tree<M>,
}

/// Writes `s` from `x`, clipped at `limit`; returns the column after it.
fn put(buf: &mut Buffer, x: u16, limit: u16, y: u16, s: &str, style: ratatui::style::Style) -> u16 {
    if x >= limit || s.is_empty() {
        return x;
    }
    let (end, _) = buf.set_stringn(x, y, s, usize::from(limit - x), style);
    end
}

fn cols(n: usize) -> u16 {
    u16::try_from(n).unwrap_or(u16::MAX)
}

impl<M> TreeW<M> {
    fn parent(&self, i: usize) -> Option<usize> {
        let d = self.t.data.row(i).depth;
        (0..i).rev().find(|&j| self.t.data.row(j).depth < d)
    }

    const DEFAULT_MARKER: &'static str = "› ";

    /// Turns an [`Act`] into the app's message under the tree's handler.
    fn dispatch(&self, act: Act) -> Option<M> {
        match &self.t.handler {
            Handler::Act(f) => Some(f(act)),
            Handler::Legacy {
                on_select,
                on_toggle,
                on_activate,
            } => match act {
                Act::Move(i) | Act::Context { item: i, .. } => Some(on_select(i)),
                Act::Fold(i) => Some(on_toggle(i)),
                Act::Activate(i) => match on_activate {
                    Some(f) => Some(f(i)),
                    None if self.t.data.row(i).state == Branch::Leaf => None,
                    None => Some(on_toggle(i)),
                },
            },
        }
    }

    /// The row under the pointer: the recorded item hit, else computed from the pointer.
    fn index_at(&self, ev: &Mouse) -> Option<usize> {
        let i = match ev.item {
            Some(i) => i,
            None => {
                let (_, y) = ev.local()?;
                self.t.scroll.offset() + usize::from(y) / usize::from(self.t.look.height.max(1))
            }
        };
        (i < self.t.data.len()).then_some(i)
    }

    /// Draws one row's built-in layout on line `y`; `x0` is after marker, indent and glyph.
    #[allow(clippy::too_many_arguments)]
    fn draw_body(
        &self,
        buf: &mut Buffer,
        row: &TreeRowRef<'_>,
        x0: u16,
        right: u16,
        y: u16,
        style: ratatui::style::Style,
        cx: &RenderCx<'_>,
    ) {
        let muted = style.fg(cx.theme.color(Role::Muted));
        let mut x0 = x0;
        if let Some((s, role)) = row.lead {
            x0 = put(
                buf,
                x0,
                right,
                y,
                &format!("{s} "),
                style.fg(cx.theme.color(role)),
            );
        }
        // Count and suffix sit at the right edge and are never cut.
        let count = row.count.map(|n| format!(" {n}")).unwrap_or_default();
        let suffix = if row.suffix.is_empty() {
            String::new()
        } else {
            format!(" {}", row.suffix)
        };
        let fixed = str_width(&count) + str_width(&suffix);
        let avail = usize::from(right.saturating_sub(x0));
        let body = avail.saturating_sub(fixed);
        let body_end = x0.saturating_add(cols(body));
        let fx = right.saturating_sub(cols(fixed)).max(x0);
        let fx = put(buf, fx, right, y, &count, muted);
        put(buf, fx, right, y, &suffix, style);

        let label_style = if row.header {
            style.add_modifier(Modifier::BOLD)
        } else {
            style
        };
        let l = str_width(row.label);
        let flag = row.flag.filter(|(s, _)| !s.is_empty());
        let glyphs = row.glyphs.filter(|(s, _)| !s.is_empty());
        let mut fp = flag.map_or(0, |(s, _)| 1 + str_width(s));
        let mut gp = glyphs.map_or(0, |(s, _)| 1 + str_width(s));
        // Drop order when short of room: secondary, glyphs, flag, then the label truncates.
        // Dropping any extra means the secondary is already gone.
        let mut dropped = false;
        if l + fp + gp > body {
            gp = 0;
            dropped = true;
        }
        if l + fp + gp > body {
            fp = 0;
        }
        let label = truncate(row.label, body);
        let mut x = put(buf, x0, body_end, y, &label, label_style);
        if l >= body {
            return;
        }
        if let (Some((s, role)), true) = (flag, fp > 0) {
            x = put(
                buf,
                x,
                body_end,
                y,
                &format!(" {s}"),
                style.fg(cx.theme.color(role)),
            );
        }
        let room = body - l - fp - gp;
        if !row.secondary.is_empty() && !dropped && room >= 2 {
            put(
                buf,
                x,
                body_end,
                y,
                &truncate(&format!(" {}", row.secondary), room),
                muted,
            );
        }
        if let (Some((s, role)), true) = (glyphs, gp > 0) {
            let gx = body_end.saturating_sub(cols(gp - 1));
            put(buf, gx, body_end, y, s, style.fg(cx.theme.color(role)));
        }
    }
}

impl<M> Widget<M> for TreeW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let look = &self.t.look;
        let h = look.height.max(1);
        self.t.scroll.set_view(area, h);
        let len = self.t.data.len();
        let visible = usize::from(area.height / h);
        if len == 0 || visible == 0 {
            return;
        }
        let sel = self.t.selected.min(len - 1);
        let off = self.t.scroll.follow(sel, len, visible);
        let marker = look.marker(Self::DEFAULT_MARKER);
        let mw = look.marker_width(Self::DEFAULT_MARKER);
        let right = area.x.saturating_add(area.width);
        for r in 0..visible.min(len - off) {
            let i = off + r;
            let y = area.y.saturating_add(cols(r).saturating_mul(h));
            let rect = Rect::new(area.x, y, area.width, h);
            let style = look.row_style(cx, i == sel);
            buf.set_style(rect, style);
            cx.hit_item(rect, i);
            let row = self.t.data.row(i);
            let blank = " ".repeat(usize::from(mw));
            let m = if i == sel { marker } else { blank.as_str() };
            let glyph = match row.state {
                Branch::Leaf => "  ",
                Branch::Closed => "▸ ",
                Branch::Open => "▾ ",
            };
            let head = format!("{m}{}{glyph}", "  ".repeat(row.depth));
            let x0 = put(buf, area.x, right, y, &head, style);
            match &look.paint {
                Some(p) => p(
                    i,
                    Rect::new(x0, y, right.saturating_sub(x0), h),
                    buf,
                    cx,
                    i == sel,
                ),
                None => self.draw_body(buf, &row, x0, right, y, style, cx),
            }
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => {
                let n = self.t.data.len() * usize::from(self.t.look.height.max(1));
                u16::try_from(n).unwrap_or(u16::MAX)
            }
            Direction::Horizontal => 0,
        }
    }

    fn focusable(&self) -> bool {
        true
    }

    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        let len = self.t.data.len();
        if len == 0 {
            return None;
        }
        let sel = self.t.selected.min(len - 1);
        if let Some(w) = ev.wheel() {
            self.t.scroll.scroll_by(isize::from(w) * 3);
            // The unchanged selection: tells the runtime to redraw at the new offset.
            return self.dispatch(Act::Move(sel));
        }
        if !(ev.is_click() || ev.is_right_click()) {
            return None;
        }
        let i = self.index_at(ev)?;
        if ev.is_right_click() {
            return self.dispatch(Act::Context {
                item: i,
                column: ev.column,
                row: ev.row,
            });
        }
        let row = self.t.data.row(i);
        if row.state != Branch::Leaf {
            let gx = self.t.look.marker_width(Self::DEFAULT_MARKER) + cols(2 * row.depth);
            if let Some((lx, _)) = ev.local()
                && (gx..gx + 2).contains(&lx)
            {
                return self.dispatch(Act::Fold(i));
            }
        }
        self.dispatch(if i == sel {
            Act::Activate(i)
        } else {
            Act::Move(i)
        })
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        let len = self.t.data.len();
        if len == 0 || !pressed(key) || !plain(key) {
            return None;
        }
        let last = len - 1;
        let sel = self.t.selected.min(last);
        let state = self.t.data.row(sel).state;
        let go = |i: usize| {
            self.t.scroll.follow_once();
            self.dispatch(Act::Move(i))
        };
        let fold = || self.dispatch(Act::Fold(sel));
        match key.code {
            KeyCode::Char('j') | KeyCode::Down => go((sel + 1).min(last)),
            KeyCode::Char('k') | KeyCode::Up => go(sel.saturating_sub(1)),
            KeyCode::Home => go(0),
            KeyCode::End => go(last),
            KeyCode::Right | KeyCode::Char('l') => match state {
                Branch::Closed => fold(),
                Branch::Open => go((sel + 1).min(last)),
                Branch::Leaf => None,
            },
            KeyCode::Left | KeyCode::Char('h') => match state {
                Branch::Open => fold(),
                _ => self.parent(sel).and_then(go),
            },
            KeyCode::Enter => self.dispatch(Act::Activate(sel)),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;
    use crate::theme::Theme;
    use ratatui::crossterm::event::{KeyEventKind, KeyModifiers};
    use ratatui::style::Style;

    impl TreeRow {
        fn new_for_test(label: &str, depth: usize, state: Branch) -> Self {
            Self {
                id: label.into(),
                label: label.into(),
                secondary: String::new(),
                suffix: String::new(),
                depth,
                state,
            }
        }
    }

    #[derive(Debug, PartialEq)]
    enum Msg {
        Sel(usize),
        Tog(usize),
        Act(usize),
    }

    fn key(code: KeyCode) -> KeyEvent {
        KeyEvent::new_with_kind(code, KeyModifiers::NONE, KeyEventKind::Press)
    }

    fn data() -> Vec<TreeNode> {
        vec![
            TreeNode::new("a", "a").children(vec![
                TreeNode::new("a1", "a1"),
                TreeNode::new("a2", "a2").children(vec![TreeNode::new("a2x", "a2x")]),
            ]),
            TreeNode::new("b", "b"),
        ]
    }

    fn node(open: &[&str], sel: usize, activate: bool) -> Node<Msg> {
        let open: HashSet<String> = open.iter().map(|s| (*s).to_owned()).collect();
        let t = tree(TreeNode::flatten(&data(), &open), sel, Msg::Sel, Msg::Tog);
        let t = if activate { t.on_activate(Msg::Act) } else { t };
        t.id("t")
    }

    #[test]
    fn flatten_depth_and_state() {
        let open: HashSet<String> = ["a", "a2"].iter().map(|s| (*s).to_owned()).collect();
        let r = TreeNode::flatten(&data(), &open);
        let got: Vec<_> = r
            .iter()
            .map(|r| (r.id.as_str(), r.depth, r.state))
            .collect();
        assert_eq!(
            got,
            vec![
                ("a", 0, Branch::Open),
                ("a1", 1, Branch::Leaf),
                ("a2", 1, Branch::Open),
                ("a2x", 2, Branch::Leaf),
                ("b", 0, Branch::Leaf)
            ]
        );
    }

    #[test]
    fn renders_glyphs_and_indent() {
        let n = node(&["a"], 0, false);
        assert_eq!(
            render_to_string(&n, 10, 4).unwrap(),
            "› ▾ a\n      a1\n    ▸ a2\n    b"
        );
    }

    #[test]
    fn keys() {
        // rows with a open: a, a1, a2, b
        let n = node(&["a"], 0, false);
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(Msg::Sel(1)));
        assert_eq!(n.on_key(&key(KeyCode::Left)), Some(Msg::Tog(0)));
        assert_eq!(n.on_key(&key(KeyCode::Right)), Some(Msg::Sel(1)));
        assert_eq!(n.on_key(&key(KeyCode::Enter)), Some(Msg::Tog(0)));
        let n = node(&["a"], 2, false);
        assert_eq!(n.on_key(&key(KeyCode::Right)), Some(Msg::Tog(2)));
        assert_eq!(n.on_key(&key(KeyCode::Left)), Some(Msg::Sel(0)));
        let n = node(&["a"], 1, false);
        assert_eq!(n.on_key(&key(KeyCode::Left)), Some(Msg::Sel(0)));
        assert_eq!(n.on_key(&key(KeyCode::Right)), None);
        assert_eq!(n.on_key(&key(KeyCode::Enter)), None);
        let n = node(&["a"], 1, true);
        assert_eq!(n.on_key(&key(KeyCode::Enter)), Some(Msg::Act(1)));
        let n = node(&["a"], 3, false);
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(Msg::Sel(3)));
    }

    #[test]
    fn selection_scrolls_into_view() {
        let sc = Scroll::default();
        let rows: Vec<TreeRow> = (0..50)
            .map(|i| TreeRow {
                id: i.to_string(),
                label: format!("n{i}"),
                secondary: String::new(),
                suffix: String::new(),
                depth: 0,
                state: Branch::Leaf,
            })
            .collect();
        let n: Node<Msg> = tree(rows, 40, Msg::Sel, Msg::Tog).scroll(&sc).id("t");
        let s = render_to_string(&n, 10, 5).unwrap();
        assert!(s.contains("›   n40"), "{s}");
        assert_eq!(sc.offset(), 36);
    }

    #[test]
    fn secondary_truncates_before_label_and_suffix_stays() {
        let rows = vec![TreeRow {
            id: "x".into(),
            label: "name".into(),
            secondary: "path/to/thing".into(),
            suffix: "✓11".into(),
            depth: 0,
            state: Branch::Leaf,
        }];
        let n: Node<Msg> = tree(rows.clone(), 0, Msg::Sel, Msg::Tog).id("t");
        assert_eq!(render_to_string(&n, 20, 1).unwrap(), "›   name path/t… ✓11");
        let n: Node<Msg> = tree(rows, 0, Msg::Sel, Msg::Tog).id("t");
        assert_eq!(render_to_string(&n, 11, 1).unwrap(), "›   na… ✓11");
    }

    use ratatui::crossterm::event::{MouseButton, MouseEventKind};
    use std::cell::{Cell, RefCell};

    /// Rows built on demand, counting `row` calls.
    struct Gen {
        n: usize,
        calls: Rc<RefCell<Vec<usize>>>,
        texts: Vec<String>,
    }

    impl Gen {
        fn new(n: usize, calls: &Rc<RefCell<Vec<usize>>>) -> Self {
            Self {
                n,
                calls: calls.clone(),
                texts: (0..n).map(|i| format!("n{i}")).collect(),
            }
        }
    }

    impl TreeData for Gen {
        fn len(&self) -> usize {
            self.n
        }
        fn row(&self, i: usize) -> TreeRowRef<'_> {
            self.calls.borrow_mut().push(i);
            // Every row is a leaf nested one deeper than its predecessor group of 10.
            let depth = if i.is_multiple_of(10) { 0 } else { 1 };
            let state = if i.is_multiple_of(10) {
                Branch::Open
            } else {
                Branch::Leaf
            };
            TreeRowRef::new(&self.texts[i], depth, state)
        }
    }

    fn acts(data: impl TreeData + 'static, sel: usize) -> Node<Act> {
        tree_data(data, sel, |a| a).id("t")
    }

    fn ms(kind: MouseEventKind, x: u16, y: u16) -> Mouse {
        Mouse::new(kind, x, y, Rect::new(0, 0, 20, 5))
    }

    const LEFT: MouseEventKind = MouseEventKind::Down(MouseButton::Left);
    const RIGHT: MouseEventKind = MouseEventKind::Down(MouseButton::Right);

    #[test]
    fn tree_data_reads_only_visible_rows() {
        let calls = Rc::new(RefCell::new(Vec::new()));
        let n = acts(Gen::new(100_000, &calls), 50_000);
        let s = render_to_string(&n, 12, 4).unwrap();
        assert!(s.contains("› "), "{s}");
        assert!(calls.borrow().len() <= 4 + 1, "{:?}", calls.borrow());
        calls.borrow_mut().clear();
        // `h` on a child scans backwards for the parent only.
        let n = acts(Gen::new(100_000, &calls), 50_003);
        render_to_string(&n, 12, 4).unwrap();
        calls.borrow_mut().clear();
        assert_eq!(n.on_key(&key(KeyCode::Left)), Some(Act::Move(50_000)));
        assert!(calls.borrow().len() < 20, "{}", calls.borrow().len());
    }

    /// A two-row tree over one fixed row (so row 0 can be unselected).
    struct One(TreeRowRef<'static>);
    impl TreeData for One {
        fn len(&self) -> usize {
            2
        }
        fn row(&self, _: usize) -> TreeRowRef<'_> {
            self.0
        }
    }

    fn rich(label: &'static str, w: u16) -> String {
        let row = TreeRowRef::new(label, 0, Branch::Leaf)
            .lead("●", Role::Success)
            .flag("NEW", Role::Warning)
            .secondary("a/long/path")
            .glyphs("✓✗", Role::Danger)
            .count(12)
            .suffix("+3");
        let s = render_to_string(&acts(One(row), 1), w, 2).unwrap();
        s.lines().next().unwrap_or_default().to_owned()
    }

    #[test]
    fn extras_layout_and_drop_order() {
        // Everything fits: lead, label, flag, secondary, right-aligned glyphs, count, suffix.
        assert_eq!(rich("name", 40), "    ● name NEW a/long/path      ✓✗ 12 +3");
        // Secondary truncates first.
        assert_eq!(rich("name", 30), "    ● name NEW a/lon… ✓✗ 12 +3");
        assert_eq!(rich("name", 26), "    ● name NEW a… ✓✗ 12 +3");
        // Then it vanishes, glyphs stay.
        assert_eq!(rich("name", 24), "    ● name NEW  ✓✗ 12 +3");
        // Glyphs go next.
        assert_eq!(rich("name", 22), "    ● name NEW   12 +3");
        // Then the flag.
        assert_eq!(rich("name", 17), "    ● name  12 +3");
        // Finally the label truncates; count and suffix stay.
        assert_eq!(rich("name", 15), "    ● na… 12 +3");
    }

    #[test]
    fn header_is_bold_and_roles_colour_cells() {
        let t = Theme::default();
        let row = |h| {
            TreeRowRef::new("Head", 0, Branch::Leaf)
                .lead("●", Role::Success)
                .flag("F", Role::Warning)
                .header(h)
        };
        let draw = |h: bool| {
            let n = acts(One(row(h)), 1);
            let area = Rect::new(0, 0, 14, 2);
            let mut b = Buffer::empty(area);
            crate::layout::render(&n, area, &mut b, &t, None).unwrap();
            b
        };
        let b = draw(true);
        // "  " marker, "  " glyph, then "● Head F".
        assert_eq!(b[(4, 0)].fg, t.color(Role::Success));
        assert!(b[(6, 0)].modifier.contains(Modifier::BOLD));
        assert_eq!(b[(11, 0)].fg, t.color(Role::Warning));
        assert!(draw(false)[(6, 0)].modifier.is_empty());
    }

    #[test]
    fn act_keys() {
        let rows = vec![
            TreeRow::new_for_test("a", 0, Branch::Open),
            TreeRow::new_for_test("a1", 1, Branch::Leaf),
            TreeRow::new_for_test("b", 0, Branch::Closed),
        ];
        let at = |sel| acts(rows.clone(), sel);
        assert_eq!(at(0).on_key(&key(KeyCode::Down)), Some(Act::Move(1)));
        assert_eq!(at(0).on_key(&key(KeyCode::Left)), Some(Act::Fold(0)));
        assert_eq!(at(0).on_key(&key(KeyCode::Right)), Some(Act::Move(1)));
        assert_eq!(at(2).on_key(&key(KeyCode::Right)), Some(Act::Fold(2)));
        assert_eq!(at(1).on_key(&key(KeyCode::Left)), Some(Act::Move(0)));
        // Enter always reaches the app, leaf or branch.
        assert_eq!(at(1).on_key(&key(KeyCode::Enter)), Some(Act::Activate(1)));
        assert_eq!(at(2).on_key(&key(KeyCode::Enter)), Some(Act::Activate(2)));
        assert_eq!(at(0).on_key(&key(KeyCode::End)), Some(Act::Move(2)));
    }

    #[test]
    fn act_mouse() {
        let rows = vec![
            TreeRow::new_for_test("a", 0, Branch::Open),
            TreeRow::new_for_test("a1", 1, Branch::Closed),
            TreeRow::new_for_test("a2", 1, Branch::Leaf),
        ];
        let n = acts(rows, 1);
        render_to_string(&n, 20, 5).unwrap();
        // Branch glyph cells: after the 2-cell marker and 2 per depth.
        assert_eq!(n.handle_mouse(&ms(LEFT, 2, 0)), Some(Act::Fold(0)));
        assert_eq!(n.handle_mouse(&ms(LEFT, 3, 0)), Some(Act::Fold(0)));
        assert_eq!(n.handle_mouse(&ms(LEFT, 4, 0)), Some(Act::Move(0)));
        assert_eq!(n.handle_mouse(&ms(LEFT, 4, 1)), Some(Act::Fold(1)));
        // Elsewhere on the selected row activates; on another row moves.
        assert_eq!(n.handle_mouse(&ms(LEFT, 9, 1)), Some(Act::Activate(1)));
        assert_eq!(n.handle_mouse(&ms(LEFT, 9, 2)), Some(Act::Move(2)));
        // A leaf has no glyph to fold.
        assert_eq!(n.handle_mouse(&ms(LEFT, 4, 2)), Some(Act::Move(2)));
        assert_eq!(
            n.handle_mouse(&ms(RIGHT, 7, 2)),
            Some(Act::Context {
                item: 2,
                column: 7,
                row: 2
            })
        );
        assert_eq!(n.handle_mouse(&ms(LEFT, 9, 4)), None);
        let m = ms(LEFT, 9, 4).with_item(Some(0));
        assert_eq!(n.handle_mouse(&m), Some(Act::Move(0)));
    }

    #[test]
    fn wheel_scrolls_and_selection_stays() {
        let sc = Scroll::default();
        let calls = Rc::new(RefCell::new(Vec::new()));
        let build = || -> Node<Act> {
            tree_data(Gen::new(100, &calls), 0, |a| a)
                .scroll(&sc)
                .id("t")
        };
        let n = build();
        render_to_string(&n, 12, 4).unwrap();
        let down = Mouse::new(MouseEventKind::ScrollDown, 1, 1, Rect::new(0, 0, 12, 4));
        assert_eq!(n.handle_mouse(&down), Some(Act::Move(0)));
        render_to_string(&build(), 12, 4).unwrap();
        assert_eq!(sc.offset(), 3);
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(Act::Move(1)));
        render_to_string(&build(), 12, 4).unwrap();
        assert_eq!(sc.offset(), 0);
    }

    #[test]
    fn painter_marker_height_and_selection_class() {
        let seen = Rc::new(Cell::new(Rect::default()));
        let s2 = seen.clone();
        let rows = vec![
            TreeRow::new_for_test("a", 0, Branch::Open),
            TreeRow::new_for_test("a1", 1, Branch::Leaf),
        ];
        let n: Node<Act> = tree_data(rows, 1, |a| a)
            .row_height(2)
            .marker(">")
            .selection_class("bg-danger")
            .paint(move |i, area, buf, _, sel| {
                if sel {
                    s2.set(area);
                }
                buf.set_string(area.x, area.y, format!("P{i}"), Style::new());
            })
            .id("t");
        let area = Rect::new(0, 0, 12, 4);
        let mut b = Buffer::empty(area);
        let t = Theme::default();
        crate::layout::render(&n, area, &mut b, &t, None).unwrap();
        // marker 1 + indent 2 + glyph 2 = 5 before the painter area.
        assert_eq!(seen.get(), Rect::new(5, 2, 7, 2));
        assert_eq!(b[(0, 2)].symbol(), ">");
        assert_eq!(b[(0, 0)].symbol(), " ");
        assert_eq!(b[(5, 2)].symbol(), "P");
        assert_eq!(b[(8, 3)].bg, t.color(Role::Danger));
        assert_ne!(b[(8, 0)].bg, t.color(Role::Danger));
    }

    #[test]
    fn legacy_mouse_mapping() {
        let n = node(&["a"], 0, false);
        render_to_string(&n, 20, 5).unwrap();
        let a = |kind, x, y| Mouse::new(kind, x, y, Rect::new(0, 0, 20, 5));
        // Glyph click toggles, other click on the selected branch toggles (Enter rule).
        assert_eq!(n.handle_mouse(&a(LEFT, 2, 0)), Some(Msg::Tog(0)));
        assert_eq!(n.handle_mouse(&a(LEFT, 9, 0)), Some(Msg::Tog(0)));
        assert_eq!(n.handle_mouse(&a(LEFT, 9, 1)), Some(Msg::Sel(1)));
        assert_eq!(n.handle_mouse(&a(RIGHT, 9, 2)), Some(Msg::Sel(2)));
        let n = node(&["a"], 1, true);
        render_to_string(&n, 20, 5).unwrap();
        assert_eq!(n.handle_mouse(&a(LEFT, 9, 1)), Some(Msg::Act(1)));
        // A selected leaf with no on_activate does nothing.
        let n = node(&["a"], 1, false);
        render_to_string(&n, 20, 5).unwrap();
        assert_eq!(n.handle_mouse(&a(LEFT, 9, 1)), None);
    }
}
