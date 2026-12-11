use std::collections::HashSet;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::support::{Scroll, plain, pressed};
use crate::class::Role;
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

/// A tree under construction; converts into a [`Node`] with `.into()` or [`Tree::id`].
pub struct Tree<M> {
    rows: Vec<TreeRow>,
    selected: usize,
    on_select: Rc<dyn Fn(usize) -> M>,
    on_toggle: Rc<dyn Fn(usize) -> M>,
    on_activate: Option<Rc<dyn Fn(usize) -> M>>,
    scroll: Scroll,
    class: String,
}

/// An expandable tree over the visible `rows` (see [`TreeNode::flatten`]); the app owns the
/// expanded set and the selection.
///
/// Keys: `j`/`k`/`↓`/`↑` move; `→`/`l` expands a closed branch, or moves to its first child
/// when open; `←`/`h` collapses an open branch, or moves to the parent; `Enter` emits
/// [`on_activate`](Tree::on_activate) if set, else toggles a branch; `Home`/`End` jump.
/// `on_toggle(i)` means "flip row `i`'s expanded state".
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
        rows,
        selected,
        on_select: Rc::new(on_select),
        on_toggle: Rc::new(on_toggle),
        on_activate: None,
        scroll: Scroll::default(),
        class: String::new(),
    }
}

impl<M> Tree<M> {
    /// Emits `f(row)` on Enter instead of toggling.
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

impl<M: 'static> From<Tree<M>> for Node<M> {
    fn from(t: Tree<M>) -> Self {
        let class = format!("grow scroll-y {}", t.class);
        Node::leaf(class.trim(), TreeW { t })
    }
}

struct TreeW<M> {
    t: Tree<M>,
}

impl<M> TreeW<M> {
    fn parent(&self, i: usize) -> Option<usize> {
        let d = self.t.rows.get(i)?.depth;
        (0..i).rev().find(|&j| self.t.rows[j].depth < d)
    }
}

impl<M> Widget<M> for TreeW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let rows = &self.t.rows;
        if rows.is_empty() {
            return;
        }
        let sel = self.t.selected.min(rows.len() - 1);
        let h = usize::from(area.height);
        let off = self.t.scroll.follow(sel, rows.len(), h);
        let base = cx.style();
        let w = usize::from(area.width);
        for (r, (i, row)) in rows.iter().enumerate().skip(off).take(h).enumerate() {
            let y = area.y + u16::try_from(r).unwrap_or(0);
            let mut style = base;
            let marker = if i == sel {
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
            let glyph = match row.state {
                Branch::Leaf => "  ",
                Branch::Closed => "▸ ",
                Branch::Open => "▾ ",
            };
            let head = format!("{marker}{}{glyph}", "  ".repeat(row.depth));
            let suffix_w = if row.suffix.is_empty() {
                0
            } else {
                str_width(&row.suffix) + 1
            };
            let head_w = str_width(&head);
            let body = w.saturating_sub(head_w + suffix_w);
            let label_w = str_width(&row.label);
            let (label, sec) = if label_w >= body {
                (truncate(&row.label, body), String::new())
            } else {
                let room = body - label_w;
                let sec = if row.secondary.is_empty() || room < 2 {
                    String::new()
                } else {
                    truncate(&format!(" {}", row.secondary), room)
                };
                (row.label.clone(), sec)
            };
            let (x, _) = buf.set_stringn(area.x, y, &head, w, style);
            let (x, _) = buf.set_stringn(x, y, &label, body, style);
            let (x, _) = buf.set_stringn(
                x,
                y,
                &sec,
                body.saturating_sub(str_width(&label)),
                style.fg(cx.theme.color(Role::Muted)),
            );
            if suffix_w > 0 {
                let sx = area.x + area.width - u16::try_from(suffix_w - 1).unwrap_or(0);
                let _ = x;
                buf.set_stringn(sx, y, &row.suffix, suffix_w - 1, style);
            }
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => u16::try_from(self.t.rows.len()).unwrap_or(u16::MAX),
            Direction::Horizontal => 0,
        }
    }

    fn focusable(&self) -> bool {
        true
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        let rows = &self.t.rows;
        if rows.is_empty() || !pressed(key) || !plain(key) {
            return None;
        }
        let last = rows.len() - 1;
        let sel = self.t.selected.min(last);
        let state = rows[sel].state;
        let go = |i: usize| Some((self.t.on_select)(i));
        let toggle = || Some((self.t.on_toggle)(sel));
        match key.code {
            KeyCode::Char('j') | KeyCode::Down => go((sel + 1).min(last)),
            KeyCode::Char('k') | KeyCode::Up => go(sel.saturating_sub(1)),
            KeyCode::Home => go(0),
            KeyCode::End => go(last),
            KeyCode::Right | KeyCode::Char('l') => match state {
                Branch::Closed => toggle(),
                Branch::Open => go((sel + 1).min(last)),
                Branch::Leaf => None,
            },
            KeyCode::Left | KeyCode::Char('h') => match state {
                Branch::Open => toggle(),
                _ => self.parent(sel).and_then(go),
            },
            KeyCode::Enter => match &self.t.on_activate {
                Some(f) => Some(f(sel)),
                None if state == Branch::Leaf => None,
                None => toggle(),
            },
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;
    use ratatui::crossterm::event::{KeyEventKind, KeyModifiers};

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
}
