use std::collections::HashSet;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::rows::RowLook;
use super::support::{NavKeys, Scroll, plain, pressed};
use crate::class::Role;
use crate::events::Mouse;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width, truncate};
use std::cell::Cell as StdCell;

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
    /// Expand this (closed) row; sent instead of [`Fold`](Act::Fold) when
    /// [`Tree::directed_fold`] is on, for owners that keep fold state themselves.
    Expand(usize),
    /// Collapse this (open) row; see [`Expand`](Act::Expand).
    Collapse(usize),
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

    /// Right-hand columns of row `i`, in order, each with its own drop rule. When non-empty
    /// they replace the row's `alert`, `count`, `suffix` and glyphs (see [`TreeCol`]). Called
    /// for the rows on screen only. Default: none.
    fn columns(&self, i: usize) -> Vec<TreeCol> {
        let _ = i;
        Vec::new()
    }

    /// Row `i` knowing whether it is the selected row, so an app can drop role colours (or
    /// change anything else) where the selection background sits under the text. The tree
    /// calls this, not [`row`](Self::row), for every row it draws. Default: `self.row(i)`.
    /// [`Tree::plain_selection`] is the switch for the common case.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{Branch, TreeData, TreeRowRef, tree_data};
    ///
    /// struct Two;
    /// impl TreeData for Two {
    ///     fn len(&self) -> usize { 2 }
    ///     fn row(&self, i: usize) -> TreeRowRef<'_> { self.row_selected(i, false) }
    ///     fn row_selected(&self, _: usize, selected: bool) -> TreeRowRef<'_> {
    ///         TreeRowRef::new(if selected { "sel" } else { "row" }, 0, Branch::Leaf)
    ///     }
    /// }
    /// let n: Node<usize> = tree_data(Two, 1, |_| 0).id("t");
    /// assert_eq!(render_to_string(&n, 10, 2).unwrap(), "    row\n›   sel");
    /// ```
    fn row_selected(&self, i: usize, selected: bool) -> TreeRowRef<'_> {
        let _ = selected;
        self.row(i)
    }

    /// Whether any row can fold, for [`FoldColumn::Auto`]. The default scans the rows until
    /// it finds a branch (`O(len)` for a leaf-only list); a large source should answer from
    /// what it already knows to keep a frame `O(viewport)`.
    fn has_branches(&self) -> bool {
        (0..self.len()).any(|i| self.row(i).state != Branch::Leaf)
    }
}

/// One right-hand column of a tree row, returned by [`TreeData::columns`].
///
/// Columns are right-aligned as a block, left to right in the order given, each after
/// [`gap`](Self::gap) blank cells. When the row is short of room the secondary text goes
/// first, then the flag, then droppable columns: lowest [`drop_order`](Self::drop_order) first
/// (ties: the rightmost first), while the label would show fewer than
/// [`TreeRowRef::min_label`] cells (default: the whole label). A [`keep`](Self::keep) column
/// never drops; the label truncates instead.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::{Act, Branch, TreeCol, TreeData, TreeRowRef, tree_data};
///
/// struct Inbox;
/// impl TreeData for Inbox {
///     fn len(&self) -> usize { 1 }
///     fn row(&self, _: usize) -> TreeRowRef<'_> { TreeRowRef::new("inbox", 0, Branch::Leaf) }
///     fn columns(&self, _: usize) -> Vec<TreeCol> {
///         vec![
///             TreeCol::new("✓✗").role(Role::Success).drop_order(0),
///             TreeCol::new("▲").role(Role::Danger).drop_order(1),
///             TreeCol::new("3").role(Role::Danger).gap(0).drop_order(1),
///             TreeCol::muted("2/9").keep(true),
///         ]
///     }
/// }
/// let n: Node<Act> = tree_data(Inbox, 0, |a| a).marker("").id("t");
/// assert_eq!(render_to_string(&n, 20, 1).unwrap(), "  inbox    ✓✗ ▲3 2/9");
/// // Short of room the glyphs go first, then the alert; the tally stays.
/// assert_eq!(render_to_string(&n, 14, 1).unwrap(), "  inbox ▲3 2/9");
/// assert_eq!(render_to_string(&n, 10, 1).unwrap(), "  inb… 2/9");
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
#[non_exhaustive]
pub struct TreeCol {
    /// The text; never cut (unless [`shrink_to`](Self::shrink_to) is set), the column
    /// drops whole.
    pub text: String,
    /// Colour role; `None` uses the row style.
    pub role: Option<Role>,
    /// Blank cells before the column (default 1).
    pub gap: u16,
    /// Lower drops first (default 0).
    pub drop_order: u8,
    /// Never drop (a short tally).
    pub keep: bool,
    /// Lose cells from the right down to this many before dropping (`None`: never cut).
    pub shrink: Option<usize>,
}

impl TreeCol {
    /// A droppable column in the row style.
    pub fn new(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            role: None,
            gap: 1,
            drop_order: 0,
            keep: false,
            shrink: None,
        }
    }

    /// A column in the muted role.
    pub fn muted(text: impl Into<String>) -> Self {
        Self::new(text).role(Role::Muted)
    }

    /// Sets the colour role.
    #[must_use]
    pub fn role(mut self, role: Role) -> Self {
        self.role = Some(role);
        self
    }

    /// Sets the blank cells before the column (`0` joins it to the previous one).
    #[must_use]
    pub fn gap(mut self, n: u16) -> Self {
        self.gap = n;
        self
    }

    /// Sets the drop order: lower drops first.
    #[must_use]
    pub fn drop_order(mut self, n: u8) -> Self {
        self.drop_order = n;
        self
    }

    /// Never drops the column.
    #[must_use]
    pub fn keep(mut self, on: bool) -> Self {
        self.keep = on;
        self
    }

    /// Lets the column lose its last cells one at a time, down to `min` cells, when the row
    /// is short of room; it does so at its [`drop_order`](Self::drop_order) turn, before it
    /// would drop. Below `min` it drops whole, unless [`keep`](Self::keep) holds it at `min`.
    /// The cut falls between graphemes, without an ellipsis. One role for the whole column;
    /// for one colour per glyph, use one column per glyph (`gap(0)`, the same `drop_order`,
    /// `keep` on the first `min`): ties drop the rightmost first.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{Act, Branch, TreeCol, TreeData, TreeRowRef, tree_data};
    ///
    /// struct Ci;
    /// impl TreeData for Ci {
    ///     fn len(&self) -> usize { 1 }
    ///     fn row(&self, _: usize) -> TreeRowRef<'_> {
    ///         TreeRowRef::new("deploy", 0, Branch::Leaf)
    ///     }
    ///     fn columns(&self, _: usize) -> Vec<TreeCol> {
    ///         vec![TreeCol::new("✓✓✗✓").role(Role::Success).shrink_to(2).keep(true)]
    ///     }
    /// }
    /// let n: Node<Act> = tree_data(Ci, 0, |a| a).marker("").id("t");
    /// assert_eq!(render_to_string(&n, 13, 1).unwrap(), "  deploy ✓✓✗✓");
    /// assert_eq!(render_to_string(&n, 11, 1).unwrap(), "  deploy ✓✓");
    /// assert_eq!(render_to_string(&n, 9, 1).unwrap(), "  dep… ✓✓");
    /// ```
    #[must_use]
    pub fn shrink_to(mut self, min: usize) -> Self {
        self.shrink = Some(min);
        self
    }

    fn width(&self) -> usize {
        usize::from(self.gap) + str_width(&self.text)
    }
}

/// `style` in `role`'s colour, or unchanged without a role or on a plain selected row.
fn tint(
    style: ratatui::style::Style,
    cx: &RenderCx<'_>,
    role: Option<Role>,
    plain: bool,
) -> ratatui::style::Style {
    match role {
        Some(r) if !plain => style.fg(cx.theme.color(r)),
        _ => style,
    }
}

/// The leading graphemes of `s` that fit in `cells`.
fn take_cells(s: &str, cells: usize) -> &str {
    use unicode_segmentation::UnicodeSegmentation;
    let mut w = 0;
    let mut end = 0;
    for (at, g) in s.grapheme_indices(true) {
        let gw = str_width(g);
        if w + gw > cells {
            break;
        }
        w += gw;
        end = at + g.len();
    }
    &s[..end]
}

/// Whether a tree draws the two-cell `▸`/`▾` fold column.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
#[non_exhaustive]
pub enum FoldColumn {
    /// On every row (leaves get blanks).
    #[default]
    Always,
    /// Only when some row can fold, asked of [`TreeData::has_branches`] each render (the
    /// default scans until it finds a branch: cheap for a flat list, `O(len)` for a leaf-only
    /// one; override it to answer in `O(1)`).
    Auto,
    /// Never: a click cannot fold, keys still can.
    Never,
}

impl<T: TreeData + ?Sized> TreeData for Rc<T> {
    fn len(&self) -> usize {
        (**self).len()
    }
    fn row(&self, i: usize) -> TreeRowRef<'_> {
        (**self).row(i)
    }
    fn columns(&self, i: usize) -> Vec<TreeCol> {
        (**self).columns(i)
    }
    fn row_selected(&self, i: usize, selected: bool) -> TreeRowRef<'_> {
        (**self).row_selected(i, selected)
    }
    fn has_branches(&self) -> bool {
        (**self).has_branches()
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
    /// The label's colour role; `None` uses the row style.
    pub label_role: Option<Role>,
    /// An alert count in a role colour, painted before [`count`](Self::count); never cut
    /// unless [`min_label`](Self::min_label) asks.
    pub alert: Option<(usize, Role)>,
    /// Right-aligned status cells, each in its own role colour, drawn back to back; when
    /// non-empty they replace [`glyphs`](Self::glyphs) and drop at the same point.
    pub glyph_cells: &'a [(&'a str, Role)],
    /// Keep at least this many label cells: `count`, then `alert`, then `suffix` give way
    /// before the label is cut below it. `None` (default): those columns never give way.
    pub min_label: Option<usize>,
    /// With [`min_label`](Self::min_label), keep the suffix anyway (a short `a/b` tally).
    pub keep_suffix: bool,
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
            label_role: None,
            alert: None,
            glyph_cells: &[],
            min_label: None,
            keep_suffix: false,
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

    /// Colours the label with `role`.
    #[must_use]
    pub fn label_role(mut self, role: Role) -> Self {
        self.label_role = Some(role);
        self
    }

    /// Sets an alert count in `role`, drawn before the muted count.
    #[must_use]
    pub fn alert(mut self, n: usize, role: Role) -> Self {
        self.alert = Some((n, role));
        self
    }

    /// Sets right-aligned status cells, one role each (replaces [`glyphs`](Self::glyphs)).
    #[must_use]
    pub fn glyph_cells(mut self, cells: &'a [(&'a str, Role)]) -> Self {
        self.glyph_cells = cells;
        self
    }

    /// Keeps at least `n` label cells before cutting it: count, alert, then suffix give way.
    #[must_use]
    pub fn min_label(mut self, n: usize) -> Self {
        self.min_label = Some(n);
        self
    }

    /// Keeps the suffix even under [`min_label`](Self::min_label).
    #[must_use]
    pub fn keep_suffix(mut self, on: bool) -> Self {
        self.keep_suffix = on;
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
///
/// `Tree` is also a [`Widget`]: an app widget can hold one and call its `render`, `on_key`
/// and `on_mouse` from its own.
pub struct Tree<M> {
    data: Box<dyn TreeData>,
    selected: usize,
    handler: Handler<M>,
    scroll: Scroll,
    class: String,
    look: RowLook,
    keys: NavKeys,
    directed: bool,
    /// Rows that fit at the last render, for page keys.
    rows: StdCell<usize>,
    /// Page size set by the app; wins over `rows`.
    page: Option<usize>,
    /// Cells of indent per level.
    indent: u16,
    fold: FoldColumn,
    /// Colour role of the fold column; `None` draws it in the row style.
    fold_role: Option<Role>,
    /// The selected row drops its role colours.
    plain_selection: bool,
    /// Paints the whole row, marker included.
    paint_row: Option<super::rows::RowPainter>,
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
        keys: NavKeys::default(),
        directed: false,
        rows: StdCell::new(1),
        page: None,
        indent: 2,
        fold: FoldColumn::Always,
        fold_role: None,
        plain_selection: false,
        paint_row: None,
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
        keys: NavKeys::default(),
        directed: false,
        rows: StdCell::new(1),
        page: None,
        indent: 2,
        fold: FoldColumn::Always,
        fold_role: None,
        plain_selection: false,
        paint_row: None,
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

    /// Like [`selection_class`](Self::selection_class), with one class while the tree has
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

    /// Which optional keys to handle: [`NavKeys::arrows_only`] frees `h`/`j`/`k`/`l`; `jump`
    /// adds `g`/`G`, `page` adds `PageUp`/`PageDown`, `space_fold` folds on `Space`.
    #[must_use]
    pub fn nav_keys(mut self, keys: NavKeys) -> Self {
        self.keys = keys;
        self
    }

    /// Emits [`Act::Expand`] / [`Act::Collapse`] instead of [`Act::Fold`] (a [`tree`]'s
    /// `on_toggle` still gets both).
    #[must_use]
    pub fn directed_fold(mut self, on: bool) -> Self {
        self.directed = on;
        self
    }

    /// Keeps the scroll window in `scroll`.
    #[must_use]
    pub fn scroll(mut self, scroll: &Scroll) -> Self {
        self.scroll = scroll.clone();
        self
    }

    /// Rows `PageUp`/`PageDown` move (with [`NavKeys::page`]) instead of the rows that fit at
    /// the last render. `0` is treated as 1.
    #[must_use]
    pub fn page_size(mut self, rows: usize) -> Self {
        self.page = Some(rows);
        self
    }

    /// Cells of indent per nesting level (default 2; `0` flattens the tree).
    #[must_use]
    pub fn indent(mut self, cells: u16) -> Self {
        self.indent = cells;
        self
    }

    /// When to draw the `▸`/`▾` fold column (default [`FoldColumn::Always`]).
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{FoldColumn, TreeNode, tree};
    /// use std::collections::HashSet;
    ///
    /// let rows = TreeNode::flatten(&[TreeNode::new("a", "a"), TreeNode::new("b", "b")], &HashSet::new());
    /// let n: Node<usize> = tree(rows, 0, |i| i, |i| i).fold_column(FoldColumn::Auto).id("t");
    /// assert_eq!(render_to_string(&n, 6, 2).unwrap(), "› a\n  b");
    /// ```
    #[must_use]
    pub fn fold_column(mut self, fold: FoldColumn) -> Self {
        self.fold = fold;
        self
    }

    /// Draws the fold column (the `▸`/`▾` glyph, and the blank cells of a leaf row) in
    /// `role`'s colour, for example [`Role::Muted`]; default: the row style.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{TreeNode, tree};
    /// use std::collections::HashSet;
    ///
    /// let rows = TreeNode::flatten(&[TreeNode::new("a", "a").children(vec![TreeNode::new("b", "b")])], &HashSet::new());
    /// let n: Node<usize> = tree(rows, 0, |i| i, |i| i).fold_role(Role::Muted).id("t");
    /// assert_eq!(render_to_string(&n, 6, 1).unwrap(), "› ▸ a");
    /// ```
    #[must_use]
    pub fn fold_role(mut self, role: Role) -> Self {
        self.fold_role = Some(role);
        self
    }

    /// Draws the selected row without role colours (label, lead, flag, glyphs, columns,
    /// muted text and the fold column all take the selection style), so text over a
    /// selection background stays legible in every theme. Default off. For a finer choice,
    /// [`TreeData::row_selected`] sees which row is selected.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{TreeNode, tree};
    /// use std::collections::HashSet;
    ///
    /// let rows = TreeNode::flatten(&[TreeNode::new("a", "a").secondary("x")], &HashSet::new());
    /// let n: Node<usize> = tree(rows, 0, |i| i, |i| i).plain_selection(true).id("t");
    /// assert_eq!(render_to_string(&n, 10, 1).unwrap(), "›   a x");
    /// ```
    #[must_use]
    pub fn plain_selection(mut self, on: bool) -> Self {
        self.plain_selection = on;
        self
    }

    /// Draws each whole row with `f(index, area, buf, cx, selected)`: no marker, indent, fold
    /// glyph or built-in label. `area` is the full row, [`row_height`](Self::row_height) lines
    /// tall, background already filled with the row style. Keys, selection, scrolling and
    /// mouse rows work as before; a click no longer folds (the app sees
    /// [`Act::Activate`] / [`Act::Move`] and decides).
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{TreeNode, tree};
    /// use std::collections::HashSet;
    ///
    /// let rows = TreeNode::flatten(&[TreeNode::new("a", "a")], &HashSet::new());
    /// let n: Node<usize> = tree(rows, 0, |i| i, |i| i)
    ///     .paint_row(|i, area, buf, _cx, sel| {
    ///         let s = format!("{}{i}", if sel { '*' } else { ' ' });
    ///         buf.set_string(area.x, area.y, s, ratatui::style::Style::new());
    ///     })
    ///     .id("t");
    /// assert_eq!(render_to_string(&n, 4, 1).unwrap(), "*0");
    /// ```
    #[must_use]
    pub fn paint_row(
        mut self,
        f: impl Fn(usize, Rect, &mut Buffer, &RenderCx<'_>, bool) + 'static,
    ) -> Self {
        self.paint_row = Some(Rc::new(f));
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
        Node::leaf(class.trim(), t)
    }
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

/// The nearest row above `i` with a smaller depth.
fn parent<D: TreeData + ?Sized>(data: &D, i: usize) -> Option<usize> {
    let d = data.row(i).depth;
    (0..i).rev().find(|&j| data.row(j).depth < d)
}

/// The fold act for row `i`: [`Act::Fold`], or the directed one.
fn fold_act<D: TreeData + ?Sized>(data: &D, i: usize, directed: bool) -> Act {
    match (directed, data.row(i).state) {
        (true, Branch::Closed) => Act::Expand(i),
        (true, Branch::Open) => Act::Collapse(i),
        _ => Act::Fold(i),
    }
}

/// The [`Act`] a tree's key gives, without a tree: for an app that keeps its own widget,
/// selection and page size. Same keys as [`tree_data`] with the default [`NavKeys`] plus
/// `PageUp`/`PageDown` by `page` rows; [`tree_key_with`] picks the keys. Only the selected row
/// and, for `←`/`h` on a child, the rows above it are read.
///
/// ```
/// use cascivo_tui::widgets::{Act, Branch, TreeRow, TreeNode, tree_key};
/// use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
/// use std::collections::HashSet;
///
/// let roots = [TreeNode::new("a", "a").children(vec![TreeNode::new("b", "b")])];
/// let rows: Vec<TreeRow> = TreeNode::flatten(&roots, &["a".to_string()].into());
/// let k = |c| KeyEvent::new(c, KeyModifiers::NONE);
/// assert_eq!(tree_key(&k(KeyCode::Left), &rows, 1, 10), Some(Act::Move(0)));
/// assert_eq!(tree_key(&k(KeyCode::Left), &rows, 0, 10), Some(Act::Fold(0)));
/// assert_eq!(tree_key(&k(KeyCode::Enter), &rows, 1, 10), Some(Act::Activate(1)));
/// assert_eq!(tree_key(&k(KeyCode::PageUp), &rows, 1, 10), Some(Act::Move(0)));
/// ```
pub fn tree_key<D: TreeData + ?Sized>(
    key: &KeyEvent,
    data: &D,
    selected: usize,
    page: usize,
) -> Option<Act> {
    tree_key_with(
        key,
        data,
        selected,
        page,
        NavKeys::default().page(true),
        false,
    )
}

/// [`tree_key`] with the optional keys from `keys` (as [`Tree::nav_keys`]) and, with
/// `directed`, [`Act::Expand`] / [`Act::Collapse`] instead of [`Act::Fold`] (as
/// [`Tree::directed_fold`]).
pub fn tree_key_with<D: TreeData + ?Sized>(
    key: &KeyEvent,
    data: &D,
    selected: usize,
    page: usize,
    keys: NavKeys,
    directed: bool,
) -> Option<Act> {
    let len = data.len();
    if len == 0 || !pressed(key) || !plain(key) {
        return None;
    }
    let last = len - 1;
    let sel = selected.min(last);
    let state = data.row(sel).state;
    let go = |i: usize| Some(Act::Move(i));
    let fold = || Some(fold_act(data, sel, directed));
    let page = page.max(1);
    match key.code {
        KeyCode::Char('j' | 'k' | 'h' | 'l') if !keys.vim => None,
        KeyCode::Char('j') | KeyCode::Down => go((sel + 1).min(last)),
        KeyCode::Char('k') | KeyCode::Up => go(sel.saturating_sub(1)),
        KeyCode::Home => go(0),
        KeyCode::End => go(last),
        KeyCode::Char('g') if keys.jump => go(0),
        KeyCode::Char('G') if keys.jump => go(last),
        KeyCode::PageUp if keys.page => go(sel.saturating_sub(page)),
        KeyCode::PageDown if keys.page => go((sel + page).min(last)),
        KeyCode::Char(' ') if keys.space_fold => match state {
            Branch::Leaf => None,
            _ => fold(),
        },
        KeyCode::Right | KeyCode::Char('l') => match state {
            Branch::Closed => fold(),
            Branch::Open => go((sel + 1).min(last)),
            Branch::Leaf => None,
        },
        KeyCode::Left | KeyCode::Char('h') => match state {
            Branch::Open => fold(),
            _ => parent(data, sel).and_then(go),
        },
        KeyCode::Enter => Some(Act::Activate(sel)),
        _ => None,
    }
}

impl<M> Tree<M> {
    const DEFAULT_MARKER: &'static str = "› ";

    /// The fold act for row `i`: [`Act::Fold`], or the directed one.
    fn fold_act(&self, i: usize) -> Act {
        fold_act(&*self.data, i, self.directed)
    }

    /// Whether this render draws the fold column.
    fn fold_shown(&self) -> bool {
        match self.fold {
            FoldColumn::Always => true,
            FoldColumn::Never => false,
            FoldColumn::Auto => self.data.has_branches(),
        }
    }

    /// Turns an [`Act`] into the app's message under the tree's handler.
    fn dispatch(&self, act: Act) -> Option<M> {
        match &self.handler {
            Handler::Act(f) => Some(f(act)),
            Handler::Legacy {
                on_select,
                on_toggle,
                on_activate,
            } => match act {
                Act::Move(i) | Act::Context { item: i, .. } => Some(on_select(i)),
                Act::Fold(i) | Act::Expand(i) | Act::Collapse(i) => Some(on_toggle(i)),
                Act::Activate(i) => match on_activate {
                    Some(f) => Some(f(i)),
                    None if self.data.row(i).state == Branch::Leaf => None,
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
                self.scroll.offset() + usize::from(y) / usize::from(self.look.height.max(1))
            }
        };
        (i < self.data.len()).then_some(i)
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
        plain: bool,
    ) {
        let muted = tint(style, cx, Some(Role::Muted), plain);
        let mut x0 = x0;
        if let Some((s, role)) = row.lead {
            x0 = put(
                buf,
                x0,
                right,
                y,
                &format!("{s} "),
                tint(style, cx, Some(role), plain),
            );
        }
        // Alert, count and suffix sit at the right edge and are never cut (unless
        // `min_label` lets them give way).
        let mut alert = row
            .alert
            .map(|(n, role)| (format!(" {n}"), role))
            .unwrap_or((String::new(), Role::Muted));
        let mut count = row.count.map(|n| format!(" {n}")).unwrap_or_default();
        let mut suffix = if row.suffix.is_empty() {
            String::new()
        } else {
            format!(" {}", row.suffix)
        };
        let avail = usize::from(right.saturating_sub(x0));
        let l = str_width(row.label);
        if let Some(min) = row.min_label {
            let need = l.min(min);
            let fixed = |a: &str, c: &str, s: &str| str_width(a) + str_width(c) + str_width(s);
            if avail.saturating_sub(fixed(&alert.0, &count, &suffix)) < need {
                count.clear();
            }
            if avail.saturating_sub(fixed(&alert.0, &count, &suffix)) < need {
                alert.0.clear();
            }
            if !row.keep_suffix && avail.saturating_sub(fixed(&alert.0, &count, &suffix)) < need {
                suffix.clear();
            }
        }
        let fixed = str_width(&alert.0) + str_width(&count) + str_width(&suffix);
        let body = avail.saturating_sub(fixed);
        let body_end = x0.saturating_add(cols(body));
        let fx = right.saturating_sub(cols(fixed)).max(x0);
        let fx = put(
            buf,
            fx,
            right,
            y,
            &alert.0,
            tint(style, cx, Some(alert.1), plain),
        );
        let fx = put(buf, fx, right, y, &count, muted);
        put(buf, fx, right, y, &suffix, style);

        let mut label_style = tint(style, cx, row.label_role, plain);
        if row.header {
            label_style = label_style.add_modifier(Modifier::BOLD);
        }
        let flag = row.flag.filter(|(s, _)| !s.is_empty());
        let single: [(&str, Role); 1];
        let cells: &[(&str, Role)] = if row.glyph_cells.is_empty() {
            match row.glyphs.filter(|(s, _)| !s.is_empty()) {
                Some(g) => {
                    single = [g];
                    &single
                }
                None => &[],
            }
        } else {
            row.glyph_cells
        };
        let gw: usize = cells.iter().map(|(s, _)| str_width(s)).sum();
        let mut fp = flag.map_or(0, |(s, _)| 1 + str_width(s));
        let mut gp = if gw == 0 { 0 } else { 1 + gw };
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
                tint(style, cx, Some(role), plain),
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
        if gp > 0 {
            let mut gx = body_end.saturating_sub(cols(gp - 1));
            for (s, role) in cells {
                gx = put(buf, gx, body_end, y, s, tint(style, cx, Some(*role), plain));
            }
        }
    }
}

/// Draws a row whose right side is [`TreeData::columns`]: lead, label, flag and secondary on
/// the left, the columns right-aligned; see [`TreeCol`] for the drop rules.
#[allow(clippy::too_many_arguments)]
fn draw_columns(
    buf: &mut Buffer,
    row: &TreeRowRef<'_>,
    columns: &[TreeCol],
    x0: u16,
    right: u16,
    y: u16,
    style: ratatui::style::Style,
    cx: &RenderCx<'_>,
    plain: bool,
) {
    let mut x0 = x0;
    if let Some((s, role)) = row.lead {
        x0 = put(
            buf,
            x0,
            right,
            y,
            &format!("{s} "),
            tint(style, cx, Some(role), plain),
        );
    }
    let avail = usize::from(right.saturating_sub(x0));
    let l = str_width(row.label);
    let need = row.min_label.map_or(l, |m| l.min(m));
    let flag = row.flag.filter(|(s, _)| !s.is_empty());
    let mut fp = flag.map_or(0, |(s, _)| 1 + str_width(s));
    // Width of each column as drawn: `None` once dropped, fewer cells once shrunk.
    let mut shown: Vec<Option<usize>> = columns.iter().map(|c| Some(c.width())).collect();
    let total = |shown: &[Option<usize>]| -> usize { shown.iter().flatten().sum() };
    // The flag goes before any column.
    if l + fp > avail.saturating_sub(total(&shown)) {
        fp = 0;
    }
    let mut order: Vec<usize> = (0..columns.len())
        .filter(|&i| !columns[i].keep || columns[i].shrink.is_some())
        .collect();
    order.sort_by_key(|&i| (columns[i].drop_order, std::cmp::Reverse(i)));
    for i in order {
        let short = need.saturating_sub(avail.saturating_sub(total(&shown)));
        if short == 0 {
            break;
        }
        let c = &columns[i];
        if let (Some(min), Some(w)) = (c.shrink, shown[i]) {
            let floor = usize::from(c.gap) + min.min(str_width(&c.text));
            let cut = w.saturating_sub(short).max(floor);
            // Cut at a grapheme boundary: a wide glyph that would straddle goes whole.
            let text = take_cells(&c.text, cut - usize::from(c.gap));
            shown[i] = Some(usize::from(c.gap) + str_width(text));
            if c.keep || avail.saturating_sub(total(&shown)) >= need {
                continue;
            }
        }
        if !c.keep {
            shown[i] = None;
        }
    }
    let fixed = total(&shown);
    let body = avail.saturating_sub(fixed);
    let body_end = x0.saturating_add(cols(body));
    let mut fx = right.saturating_sub(cols(fixed)).max(x0);
    for (c, w) in columns.iter().zip(&shown) {
        let Some(w) = w else { continue };
        fx = fx.saturating_add(c.gap);
        let st = tint(style, cx, c.role, plain);
        fx = put(
            buf,
            fx,
            right,
            y,
            take_cells(&c.text, w - usize::from(c.gap)),
            st,
        );
    }
    let mut label_style = tint(style, cx, row.label_role, plain);
    if row.header {
        label_style = label_style.add_modifier(Modifier::BOLD);
    }
    let mut x = put(
        buf,
        x0,
        body_end,
        y,
        &truncate(row.label, body),
        label_style,
    );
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
            tint(style, cx, Some(role), plain),
        );
    }
    let room = body.saturating_sub(l + fp);
    if !row.secondary.is_empty() && room >= 2 {
        put(
            buf,
            x,
            body_end,
            y,
            &truncate(&format!(" {}", row.secondary), room),
            tint(style, cx, Some(Role::Muted), plain),
        );
    }
}

impl<M> Widget<M> for Tree<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let look = &self.look;
        let h = look.height.max(1);
        self.scroll.set_view(area, h);
        let len = self.data.len();
        let visible = usize::from(area.height / h);
        self.rows.set(visible.max(1));
        if len == 0 || visible == 0 {
            return;
        }
        let sel = self.selected.min(len - 1);
        let off = self.scroll.follow(sel, len, visible);
        let marker = look.marker(Self::DEFAULT_MARKER);
        let mw = look.marker_width(Self::DEFAULT_MARKER);
        let right = area.x.saturating_add(area.width);
        let fold = self.paint_row.is_none() && self.fold_shown();
        let indent = " ".repeat(usize::from(self.indent));
        for r in 0..visible.min(len - off) {
            let i = off + r;
            let y = area.y.saturating_add(cols(r).saturating_mul(h));
            let rect = Rect::new(area.x, y, area.width, h);
            let style = look.row_style(cx, i == sel);
            buf.set_style(rect, style);
            cx.hit_item(rect, i);
            if let Some(p) = &self.paint_row {
                p(i, rect, buf, cx, i == sel);
                continue;
            }
            let row = self.data.row_selected(i, i == sel);
            let plain = self.plain_selection && i == sel;
            let blank = " ".repeat(usize::from(mw));
            let m = if i == sel { marker } else { blank.as_str() };
            let glyph = match (fold, row.state) {
                (false, _) => "",
                (true, Branch::Leaf) => "  ",
                (true, Branch::Closed) => "▸ ",
                (true, Branch::Open) => "▾ ",
            };
            let head = format!("{m}{}", indent.repeat(row.depth));
            let x0 = put(buf, area.x, right, y, &head, style);
            let x0 = put(
                buf,
                x0,
                right,
                y,
                glyph,
                tint(style, cx, self.fold_role, plain),
            );
            match &look.paint {
                Some(p) => p(
                    i,
                    Rect::new(x0, y, right.saturating_sub(x0), h),
                    buf,
                    cx,
                    i == sel,
                ),
                None => {
                    let cols = self.data.columns(i);
                    if cols.is_empty() {
                        self.draw_body(buf, &row, x0, right, y, style, cx, plain);
                    } else {
                        draw_columns(buf, &row, &cols, x0, right, y, style, cx, plain);
                    }
                }
            }
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => {
                let n = self.data.len() * usize::from(self.look.height.max(1));
                u16::try_from(n).unwrap_or(u16::MAX)
            }
            Direction::Horizontal => 0,
        }
    }

    fn focusable(&self) -> bool {
        true
    }

    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        let len = self.data.len();
        if len == 0 {
            return None;
        }
        let sel = self.selected.min(len - 1);
        if let Some(w) = ev.wheel() {
            self.scroll.scroll_by(isize::from(w) * 3);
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
        let row = self.data.row(i);
        if row.state != Branch::Leaf && self.paint_row.is_none() && self.fold_shown() {
            let gx = self
                .look
                .marker_width(Self::DEFAULT_MARKER)
                .saturating_add(cols(usize::from(self.indent) * row.depth));
            if let Some((lx, _)) = ev.local()
                && (gx..gx + 2).contains(&lx)
            {
                return self.dispatch(self.fold_act(i));
            }
        }
        self.dispatch(if i == sel {
            Act::Activate(i)
        } else {
            Act::Move(i)
        })
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        let page = self.page.unwrap_or_else(|| self.rows.get());
        let act = tree_key_with(
            key,
            &*self.data,
            self.selected,
            page,
            self.keys,
            self.directed,
        )?;
        if let Act::Move(_) = act {
            self.scroll.follow_once();
        }
        self.dispatch(act)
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

    /// Fixed borrowed rows for `tree_data` tests.
    struct Fixed(Vec<TreeRowRef<'static>>);
    impl TreeData for Fixed {
        fn len(&self) -> usize {
            self.0.len()
        }
        fn row(&self, i: usize) -> TreeRowRef<'_> {
            self.0[i]
        }
    }

    fn one(r: TreeRowRef<'static>) -> Node<Act> {
        // Row 1 is selected so row 0 draws with the blank marker.
        tree_data(
            Fixed(vec![r, TreeRowRef::new("z", 0, Branch::Leaf)]),
            1,
            |a| a,
        )
        .id("t")
    }

    fn first_line(n: &Node<Act>, w: u16) -> String {
        render_to_string(n, w, 2)
            .unwrap()
            .lines()
            .next()
            .unwrap()
            .to_owned()
    }

    fn buf(n: &Node<Act>, w: u16, focused: Option<&str>) -> Buffer {
        let area = Rect::new(0, 0, w, 2);
        let mut b = Buffer::empty(area);
        crate::layout::render(n, area, &mut b, &Theme::default(), focused).unwrap();
        b
    }

    #[test]
    fn tree_embeds_in_an_app_widget() {
        struct Wrap(Tree<Act>);
        impl Widget<Act> for Wrap {
            fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
                self.0.render(area, buf, cx);
            }
            fn focusable(&self) -> bool {
                true
            }
            fn on_key(&self, key: &KeyEvent) -> Option<Act> {
                self.0.on_key(key)
            }
            fn on_mouse(&self, ev: &Mouse) -> Option<Act> {
                self.0.on_mouse(ev)
            }
        }
        let rows = vec![
            TreeRow::new_for_test("a", 0, Branch::Open),
            TreeRow::new_for_test("a1", 1, Branch::Leaf),
        ];
        let n: Node<Act> = Node::leaf("", Wrap(tree_data(rows, 0, |a| a))).id("w");
        assert_eq!(render_to_string(&n, 10, 2).unwrap(), "› ▾ a\n      a1");
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(Act::Move(1)));
        let area = Rect::new(0, 0, 10, 2);
        let ev = Mouse::new(
            ratatui::crossterm::event::MouseEventKind::Down(
                ratatui::crossterm::event::MouseButton::Left,
            ),
            2,
            0,
            area,
        );
        assert_eq!(n.handle_mouse(&ev), Some(Act::Fold(0)));
    }

    #[test]
    fn nav_keys_in_tree() {
        let rows: Vec<TreeRow> = (0..10)
            .map(|i| TreeRow::new_for_test(&format!("r{i}"), 0, Branch::Leaf))
            .collect();
        let n: Node<Act> = tree_data(rows.clone(), 4, |a| a)
            .nav_keys(NavKeys::all().vim(false))
            .id("t");
        render_to_string(&n, 8, 3).unwrap();
        for c in ['j', 'k', 'h', 'l'] {
            assert_eq!(n.on_key(&key(KeyCode::Char(c))), None, "{c}");
        }
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(Act::Move(5)));
        assert_eq!(n.on_key(&key(KeyCode::Char('g'))), Some(Act::Move(0)));
        assert_eq!(n.on_key(&key(KeyCode::Char('G'))), Some(Act::Move(9)));
        assert_eq!(n.on_key(&key(KeyCode::PageDown)), Some(Act::Move(7)));
        assert_eq!(n.on_key(&key(KeyCode::PageUp)), Some(Act::Move(1)));
        // Space on a leaf does nothing.
        assert_eq!(n.on_key(&key(KeyCode::Char(' '))), None);
        // Defaults: no g, no pages, no space.
        let d: Node<Act> = tree_data(rows, 4, |a| a).id("t");
        render_to_string(&d, 8, 3).unwrap();
        assert_eq!(d.on_key(&key(KeyCode::Char('j'))), Some(Act::Move(5)));
        assert_eq!(d.on_key(&key(KeyCode::Char('g'))), None);
        assert_eq!(d.on_key(&key(KeyCode::PageDown)), None);
        assert_eq!(d.on_key(&key(KeyCode::Char(' '))), None);
    }

    #[test]
    fn directed_fold_and_space() {
        let closed = || {
            vec![
                TreeRow::new_for_test("a", 0, Branch::Closed),
                TreeRow::new_for_test("b", 0, Branch::Leaf),
            ]
        };
        let n: Node<Act> = tree_data(closed(), 0, |a| a)
            .directed_fold(true)
            .nav_keys(NavKeys::default().space_fold(true))
            .id("t");
        assert_eq!(n.on_key(&key(KeyCode::Right)), Some(Act::Expand(0)));
        assert_eq!(n.on_key(&key(KeyCode::Char(' '))), Some(Act::Expand(0)));
        let open = vec![
            TreeRow::new_for_test("a", 0, Branch::Open),
            TreeRow::new_for_test("a1", 1, Branch::Leaf),
        ];
        let n: Node<Act> = tree_data(open, 0, |a| a).directed_fold(true).id("t");
        assert_eq!(n.on_key(&key(KeyCode::Left)), Some(Act::Collapse(0)));
        // A `tree` still gets on_toggle for both.
        let l: Node<Msg> = tree(closed(), 0, Msg::Sel, Msg::Tog)
            .directed_fold(true)
            .id("t");
        assert_eq!(l.on_key(&key(KeyCode::Right)), Some(Msg::Tog(0)));
        // Without directed_fold, Space folds with Act::Fold.
        let f: Node<Act> = tree_data(closed(), 0, |a| a)
            .nav_keys(NavKeys::default().space_fold(true))
            .id("t");
        assert_eq!(f.on_key(&key(KeyCode::Char(' '))), Some(Act::Fold(0)));
    }

    #[test]
    fn row_alert_label_role_and_glyph_cells() {
        const CELLS: &[(&str, Role)] = &[("A", Role::Success), ("B", Role::Danger)];
        let t = Theme::default();
        let n = one(TreeRowRef::new("x", 0, Branch::Leaf)
            .alert(3, Role::Danger)
            .count(5));
        assert_eq!(first_line(&n, 12), "    x    3 5");
        let b = buf(&n, 12, None);
        assert_eq!(b[(9, 0)].fg, t.color(Role::Danger));
        assert_eq!(b[(11, 0)].fg, t.color(Role::Muted));

        let n = one(TreeRowRef::new("x", 0, Branch::Leaf)
            .label_role(Role::Accent)
            .glyph_cells(CELLS));
        assert_eq!(first_line(&n, 10), "    x   AB");
        let b = buf(&n, 10, None);
        assert_eq!(b[(4, 0)].fg, t.color(Role::Accent));
        assert_eq!(b[(8, 0)].fg, t.color(Role::Success));
        assert_eq!(b[(9, 0)].fg, t.color(Role::Danger));
    }

    #[test]
    fn min_label_lets_columns_give_way() {
        let base = || {
            TreeRowRef::new("abcdef", 0, Branch::Leaf)
                .count(12)
                .suffix("3/4")
        };
        // Default: count and suffix never give way.
        assert_eq!(first_line(&one(base()), 14), "    ab… 12 3/4");
        // The count goes first.
        assert_eq!(first_line(&one(base().min_label(4)), 14), "    abcdef 3/4");
        // Then the suffix, unless kept.
        assert_eq!(first_line(&one(base().min_label(4)), 10), "    abcdef");
        assert_eq!(
            first_line(&one(base().min_label(4).keep_suffix(true)), 10),
            "    a… 3/4"
        );
    }

    #[test]
    fn tree_selection_classes_follow_focus() {
        let t = Theme::default();
        let rows = vec![
            TreeRow::new_for_test("a", 0, Branch::Leaf),
            TreeRow::new_for_test("b", 0, Branch::Leaf),
        ];
        let n: Node<Act> = tree_data(rows, 1, |a| a)
            .selection_classes("bg-danger", "bg-success")
            .id("t");
        assert_eq!(buf(&n, 8, Some("t"))[(4, 1)].bg, t.color(Role::Danger));
        assert_eq!(buf(&n, 8, None)[(4, 1)].bg, t.color(Role::Success));
    }

    /// `Fixed` rows plus per-row columns.
    struct WithCols(Vec<TreeRowRef<'static>>, Vec<TreeCol>);
    impl TreeData for WithCols {
        fn len(&self) -> usize {
            self.0.len()
        }
        fn row(&self, i: usize) -> TreeRowRef<'_> {
            self.0[i]
        }
        fn columns(&self, i: usize) -> Vec<TreeCol> {
            if i == 0 { self.1.clone() } else { Vec::new() }
        }
    }

    fn cols_line(row: TreeRowRef<'static>, cols: Vec<TreeCol>, w: u16) -> String {
        let z = TreeRowRef::new("z", 0, Branch::Leaf);
        let n = tree_data(WithCols(vec![row, z], cols), 1, |a| a)
            .marker("")
            .fold_column(FoldColumn::Never)
            .id("t");
        first_line(&n, w)
    }

    #[test]
    fn columns_order_gap_and_roles() {
        let t = Theme::default();
        let row = TreeRowRef::new("ab", 0, Branch::Leaf)
            .count(9)
            .suffix("ignored");
        let cols = vec![
            TreeCol::new("G").role(Role::Success),
            TreeCol::new("!").role(Role::Danger),
            TreeCol::new("4").role(Role::Danger).gap(0),
            TreeCol::muted("1/2"),
        ];
        // Columns replace count and suffix; `gap(0)` joins `!` and `4`.
        assert_eq!(cols_line(row, cols.clone(), 12), "ab  G !4 1/2");
        let z = TreeRowRef::new("z", 0, Branch::Leaf);
        let n = tree_data(WithCols(vec![row, z], cols), 1, |a| a)
            .marker("")
            .fold_column(FoldColumn::Never)
            .id("t");
        let b = buf(&n, 12, None);
        assert_eq!(b[(4, 0)].fg, t.color(Role::Success));
        assert_eq!(b[(7, 0)].fg, t.color(Role::Danger));
        assert_eq!(b[(9, 0)].fg, t.color(Role::Muted));
    }

    #[test]
    fn columns_drop_order_keep_and_min_label() {
        let row = || TreeRowRef::new("label", 0, Branch::Leaf).flag("F", Role::Warning);
        let cols = || {
            vec![
                TreeCol::new("aa").drop_order(2),
                TreeCol::new("bb").drop_order(1),
                TreeCol::new("cc").drop_order(1),
                TreeCol::new("9/9").keep(true),
            ]
        };
        assert_eq!(cols_line(row(), cols(), 20), "label F aa bb cc 9/9");
        // The flag goes first.
        assert_eq!(cols_line(row(), cols(), 18), "label aa bb cc 9/9");
        // Then drop_order 1, rightmost first.
        assert_eq!(cols_line(row(), cols(), 15), "label aa bb 9/9");
        assert_eq!(cols_line(row(), cols(), 12), "label aa 9/9");
        assert_eq!(cols_line(row(), cols(), 9), "label 9/9");
        // A kept column never drops: the label truncates.
        assert_eq!(cols_line(row(), cols(), 7), "la… 9/9");
        // min_label lets columns stay while the label keeps 3 cells.
        assert_eq!(cols_line(row(), cols(), 11), "label   9/9");
        assert_eq!(cols_line(row().min_label(3), cols(), 11), "lab… aa 9/9");
    }

    #[test]
    fn indent_fold_column_and_mouse() {
        let roots = vec![TreeNode::new("a", "a").children(vec![
            TreeNode::new("b", "b").children(vec![TreeNode::new("c", "c")]),
        ])];
        let open: HashSet<String> = ["a".to_owned()].into();
        let rows = || TreeNode::flatten(&roots, &open);
        let n = tree(rows(), 0, Msg::Sel, Msg::Tog).indent(1).id("t");
        assert_eq!(render_to_string(&n, 8, 2).unwrap(), "› ▾ a\n   ▸ b");
        // The glyph of `b` is at marker (2) + indent (1).
        let m = |x| Mouse::new(LEFT, x, 1, Rect::new(0, 0, 8, 2));
        assert_eq!(n.handle_mouse(&m(3)), Some(Msg::Tog(1)));
        let n = tree(rows(), 0, Msg::Sel, Msg::Tog)
            .fold_column(FoldColumn::Never)
            .id("t");
        assert_eq!(render_to_string(&n, 8, 2).unwrap(), "› a\n    b");
        assert_eq!(n.handle_mouse(&m(4)), Some(Msg::Sel(1)));
        // Auto keeps the column while any row can fold, drops it for a flat list.
        let n = tree(rows(), 0, Msg::Sel, Msg::Tog)
            .fold_column(FoldColumn::Auto)
            .id("t");
        assert_eq!(render_to_string(&n, 8, 2).unwrap(), "› ▾ a\n    ▸ b");
        let flat = TreeNode::flatten(&[TreeNode::new("x", "x")], &HashSet::new());
        let n = tree(flat, 0, Msg::Sel, Msg::Tog)
            .fold_column(FoldColumn::Auto)
            .id("t");
        assert_eq!(render_to_string(&n, 8, 1).unwrap(), "› x");
    }

    #[test]
    fn paint_row_owns_the_line() {
        let open: HashSet<String> = ["a".to_owned()].into();
        let n = tree(TreeNode::flatten(&data(), &open), 1, Msg::Sel, Msg::Tog)
            .paint_row(|i, area, buf, _cx, sel| {
                assert_eq!(area.x, 0);
                let s = format!("{}{i}", if sel { '>' } else { '-' });
                buf.set_string(area.x, area.y, s, Style::new());
            })
            .id("t");
        assert_eq!(render_to_string(&n, 6, 3).unwrap(), "-0\n>1\n-2");
        // A click where the glyph would be selects instead of folding.
        let m = Mouse::new(LEFT, 2, 0, Rect::new(0, 0, 6, 3));
        assert_eq!(n.handle_mouse(&m), Some(Msg::Sel(0)));
    }

    #[test]
    fn tree_key_matches_the_widget() {
        let open: HashSet<String> = ["a", "a2"].iter().map(|s| (*s).to_owned()).collect();
        let rows = TreeNode::flatten(&data(), &open);
        let codes = [
            KeyCode::Down,
            KeyCode::Up,
            KeyCode::Left,
            KeyCode::Right,
            KeyCode::Home,
            KeyCode::End,
            KeyCode::Enter,
            KeyCode::Char(' '),
            KeyCode::Char('g'),
            KeyCode::Char('j'),
            KeyCode::Char('x'),
        ];
        for keys in [NavKeys::default(), NavKeys::all(), NavKeys::arrows_only()] {
            for directed in [false, true] {
                for sel in 0..rows.len() {
                    let n = tree_data(rows.clone(), sel, |a| a)
                        .nav_keys(keys)
                        .directed_fold(directed)
                        .id("t");
                    for c in codes {
                        assert_eq!(
                            n.on_key(&key(c)),
                            tree_key_with(&key(c), &rows, sel, 1, keys, directed),
                            "{keys:?} {directed} {sel} {c:?}"
                        );
                    }
                }
            }
        }
        assert_eq!(tree_key(&key(KeyCode::Down), &rows[..0], 0, 3), None);
        assert_eq!(
            tree_key(&key(KeyCode::PageDown), &rows, 0, 3),
            Some(Act::Move(3))
        );
        assert_eq!(tree_key(&key(KeyCode::Char('G')), &rows, 0, 3), None);
    }

    #[test]
    fn page_size_overrides_rendered_rows() {
        let rows: Vec<TreeRow> = (0..50)
            .map(|i| TreeRow::new_for_test(&format!("r{i}"), 0, Branch::Leaf))
            .collect();
        let n = tree_data(rows.clone(), 10, |a| a)
            .nav_keys(NavKeys::all())
            .id("t");
        render_to_string(&n, 8, 4).unwrap();
        assert_eq!(n.on_key(&key(KeyCode::PageDown)), Some(Act::Move(14)));
        let n = tree_data(rows, 10, |a| a)
            .nav_keys(NavKeys::all())
            .page_size(20)
            .id("t");
        render_to_string(&n, 8, 4).unwrap();
        assert_eq!(n.on_key(&key(KeyCode::PageDown)), Some(Act::Move(30)));
        assert_eq!(n.on_key(&key(KeyCode::PageUp)), Some(Act::Move(0)));
    }

    #[test]
    fn tree_selection_mono() {
        use crate::theme::ColorDepth;
        let rows = vec![
            TreeRow::new_for_test("a", 0, Branch::Leaf),
            TreeRow::new_for_test("b", 0, Branch::Leaf),
        ];
        let n = tree_data(rows, 1, |a| a)
            .selection_class("bg-accent")
            .selection_mono("reverse")
            .id("t");
        let area = Rect::new(0, 0, 6, 2);
        let mono = Theme::default().quantize(ColorDepth::None);
        let mut b = Buffer::empty(area);
        crate::layout::render(&n, area, &mut b, &mono, None).unwrap();
        assert!(b[(4, 1)].modifier.contains(Modifier::REVERSED));
        assert!(!b[(4, 0)].modifier.contains(Modifier::REVERSED));
        let mut b = Buffer::empty(area);
        crate::layout::render(&n, area, &mut b, &Theme::default(), Some("t")).unwrap();
        assert!(!b[(4, 1)].modifier.contains(Modifier::REVERSED));
    }

    // #370 W1: the selected row can drop its role colours.
    #[test]
    fn plain_selection_drops_role_colours() {
        let t = Theme::default();
        let row = TreeRowRef::new("Head", 0, Branch::Leaf)
            .lead("●", Role::Success)
            .flag("F", Role::Warning);
        let draw = |sel: usize, plain: bool| {
            let n: Node<Act> = tree_data(One(row), sel, |a| a)
                .plain_selection(plain)
                .id("t");
            let area = Rect::new(0, 0, 14, 2);
            let mut b = Buffer::empty(area);
            crate::layout::render(&n, area, &mut b, &t, None).unwrap();
            b
        };
        // Selected and plain: lead and flag take the row style.
        let b = draw(0, true);
        assert_eq!(b[(4, 0)].fg, b[(6, 0)].fg);
        assert_ne!(b[(4, 0)].fg, t.color(Role::Success));
        assert_ne!(b[(11, 0)].fg, t.color(Role::Warning));
        // Not selected: roles stay; plain off: roles stay on the selection too.
        assert_eq!(draw(1, true)[(4, 0)].fg, t.color(Role::Success));
        assert_eq!(draw(0, false)[(4, 0)].fg, t.color(Role::Success));
    }

    struct SelAware;
    impl TreeData for SelAware {
        fn len(&self) -> usize {
            3
        }
        fn row(&self, i: usize) -> TreeRowRef<'_> {
            self.row_selected(i, false)
        }
        fn row_selected(&self, _: usize, selected: bool) -> TreeRowRef<'_> {
            TreeRowRef::new(if selected { "SEL" } else { "row" }, 0, Branch::Leaf)
        }
    }

    #[test]
    fn row_selected_sees_the_selection() {
        let n = tree_data(SelAware, 1, |a: Act| a)
            .marker("")
            .fold_column(FoldColumn::Never)
            .id("t");
        assert_eq!(render_to_string(&n, 5, 3).unwrap(), "row\nSEL\nrow");
        // Through an `Rc` too.
        let n = tree_data(Rc::new(SelAware), 2, |a: Act| a)
            .marker("")
            .fold_column(FoldColumn::Never)
            .id("t");
        assert_eq!(render_to_string(&n, 5, 3).unwrap(), "row\nrow\nSEL");
    }

    // #370 W2: a column loses its last cells down to a minimum.
    #[test]
    fn shrink_to_cuts_from_the_right() {
        let row = TreeRowRef::new("label", 0, Branch::Leaf);
        let c = || {
            vec![
                TreeCol::new("abcd").shrink_to(2).keep(true),
                TreeCol::muted("9").keep(true),
            ]
        };
        assert_eq!(cols_line(row, c(), 12), "label abcd 9");
        assert_eq!(cols_line(row, c(), 11), "label abc 9");
        assert_eq!(cols_line(row, c(), 10), "label ab 9");
        // Held at the minimum by `keep`; the label truncates.
        assert_eq!(cols_line(row, c(), 9), "lab… ab 9");
        // Without `keep` it drops whole once below the minimum.
        let d = || {
            vec![
                TreeCol::new("abcd").shrink_to(2),
                TreeCol::muted("9").keep(true),
            ]
        };
        assert_eq!(cols_line(row, d(), 10), "label ab 9");
        assert_eq!(cols_line(row, d(), 9), "label   9");
        // Wide glyphs are never split.
        let w = vec![TreeCol::new("✓界✓").shrink_to(1)];
        assert_eq!(cols_line(row, w.clone(), 9), "label ✓界");
        assert_eq!(cols_line(row, w, 8), "label  ✓");
    }

    #[test]
    fn shrink_respects_drop_order_and_min_label() {
        let row = TreeRowRef::new("label", 0, Branch::Leaf).min_label(3);
        let c = || {
            vec![
                TreeCol::new("xx").drop_order(0),
                TreeCol::new("abcd").shrink_to(1).drop_order(1).keep(true),
            ]
        };
        assert_eq!(cols_line(row, c(), 13), "label xx abcd");
        // The label gives way down to `min_label` first, then `xx` drops, then the shrink.
        assert_eq!(cols_line(row, c(), 11), "la… xx abcd");
        assert_eq!(cols_line(row, c(), 8), "la… abcd");
        assert_eq!(cols_line(row, c(), 6), "la… ab");
    }

    #[test]
    fn per_glyph_columns_keep_their_roles() {
        let t = Theme::default();
        let cols = vec![
            TreeCol::new("✓")
                .role(Role::Success)
                .gap(1)
                .drop_order(0)
                .keep(true),
            TreeCol::new("✗").role(Role::Danger).gap(0).drop_order(0),
            TreeCol::new("✓").role(Role::Success).gap(0).drop_order(0),
        ];
        let row = TreeRowRef::new("label", 0, Branch::Leaf);
        assert_eq!(cols_line(row, cols.clone(), 9), "label ✓✗✓");
        assert_eq!(cols_line(row, cols.clone(), 8), "label ✓✗");
        assert_eq!(cols_line(row, cols.clone(), 6), "lab… ✓");
        let n = tree_data(WithCols(vec![row], cols), 0, |a| a)
            .marker("")
            .fold_column(FoldColumn::Never)
            .id("t");
        let area = Rect::new(0, 0, 8, 1);
        let mut b = Buffer::empty(area);
        crate::layout::render(&n, area, &mut b, &t, None).unwrap();
        assert_eq!(b[(6, 0)].fg, t.color(Role::Success));
        assert_eq!(b[(7, 0)].fg, t.color(Role::Danger));
    }

    // #370 W3: the fold column takes its own role, leaf blanks included.
    #[test]
    fn fold_role_colours_the_fold_column() {
        let t = Theme::default();
        let rows = TreeNode::flatten(&data(), &HashSet::new());
        let n: Node<usize> = tree(rows, 0, |i| i, |i| i)
            .marker("")
            .fold_role(Role::Muted)
            .id("t");
        let area = Rect::new(0, 0, 10, 2);
        let mut b = Buffer::empty(area);
        crate::layout::render(&n, area, &mut b, &t, None).unwrap();
        for y in 0..2 {
            assert_eq!(b[(0, y)].fg, t.color(Role::Muted), "row {y}");
            assert_ne!(b[(2, y)].fg, t.color(Role::Muted), "row {y}");
        }
        let n: Node<usize> = tree(TreeNode::flatten(&data(), &HashSet::new()), 0, |i| i, |i| i)
            .marker("")
            .id("t");
        let mut c = Buffer::empty(area);
        crate::layout::render(&n, area, &mut c, &t, None).unwrap();
        assert_ne!(c[(0, 0)].fg, t.color(Role::Muted));
    }

    // #370 W4: `FoldColumn::Auto` asks the data instead of scanning.
    #[test]
    fn auto_fold_asks_has_branches() {
        use std::cell::Cell as C;
        struct Big<'a>(&'a C<usize>, bool);
        impl TreeData for Big<'_> {
            fn len(&self) -> usize {
                100_000
            }
            fn row(&self, _: usize) -> TreeRowRef<'_> {
                self.0.set(self.0.get() + 1);
                TreeRowRef::new("r", 0, Branch::Leaf)
            }
            fn has_branches(&self) -> bool {
                self.1
            }
        }
        let reads: &'static C<usize> = Box::leak(Box::new(C::new(0)));
        let n = tree_data(Big(reads, false), 0, |a: Act| a)
            .fold_column(FoldColumn::Auto)
            .marker("")
            .id("t");
        assert_eq!(render_to_string(&n, 4, 3).unwrap(), "r\nr\nr");
        assert!(reads.get() <= 6, "read {} rows", reads.get());
        let n = tree_data(Big(reads, true), 0, |a: Act| a)
            .fold_column(FoldColumn::Auto)
            .marker("")
            .id("t");
        assert_eq!(render_to_string(&n, 4, 1).unwrap(), "  r");
        // The default still scans.
        let rows = TreeNode::flatten(&data(), &HashSet::new());
        assert!(rows.has_branches());
        let flat = TreeNode::flatten(&[TreeNode::new("a", "a")], &HashSet::new());
        assert!(!flat.has_branches());
    }
}
