//! The view tree: containers ([`col`], [`row`]) and leaf widgets ([`text`], [`spacer`], …).
//!
//! # Message design
//!
//! [`Node<M>`] is generic over the app's message type, defaulting to `()`. A leaf holds a
//! `Box<dyn Widget<M>>`, so a focused widget turns a key straight into an `M`
//! ([`Widget::on_key`]) with no type erasure and no downcast that could fail at runtime.
//! Widgets that emit messages either clone a stored value (`on_press: M` with `M: Clone`) or
//! call a stored `Rc<dyn Fn(..) -> M>`; both are `'static`, which is why [`Node::leaf`] needs
//! `M: 'static`. The tree is single-threaded (`Node: !Send`). Builders are generic over `M`,
//! so `M` is inferred from where the tree goes (`App::view`'s return type, or a `&Node`
//! parameter that pins the default `()`); a tree used nowhere needs `let n: Node = …`.
//!
//! Class strings are parsed once, when the node is built, through a per-thread
//! [`ClassCache`]. A bad class is stored in the node and returned by
//! [`layout::render`](crate::layout::render) as [`TuiError::Class`](crate::TuiError::Class);
//! it is never ignored.

use std::cell::RefCell;
use std::fmt;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::KeyEvent;

use crate::events::Mouse;
use ratatui::layout::{Alignment, Direction, Rect};
use ratatui::text::{Line, Span, Text as RText};
use ratatui::widgets::{Paragraph, Widget as _, Wrap};

use crate::class::{ClassCache, ClassStyle, Flow, TextAlign};
use crate::error::ClassError;
use crate::layout::RenderCx;

thread_local! {
    static CACHE: RefCell<ClassCache> = RefCell::new(ClassCache::new());
}

fn parse_cached(s: &str) -> Result<Rc<ClassStyle>, ClassError> {
    CACHE.with(|c| c.borrow_mut().get(s))
}

/// A leaf of the view tree. Implement it to add a component.
///
/// The layout engine draws the node's border, background and padding first; `render` gets
/// the inner rect.
pub trait Widget<M> {
    /// Draws the widget into `area` (already inside border and padding; never empty).
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>);

    /// Natural size in cells along `axis`, excluding border and padding. Used for a leaf's
    /// main-axis `Length` when it has no size class, and for `shrink-0` / `items-*`.
    fn intrinsic(&self, axis: Direction) -> u16 {
        let _ = axis;
        0
    }

    /// Like [`intrinsic`](Self::intrinsic), for a leaf that has `width` cells on offer and the
    /// node's classes `cs`. Override when the height depends on the width (wrapping).
    fn intrinsic_in(&self, axis: Direction, width: u16, cs: &ClassStyle) -> u16 {
        let _ = (width, cs);
        self.intrinsic(axis)
    }

    /// Whether a node holding this widget joins the focus ring when it has an
    /// [`id`](Node::id).
    fn focusable(&self) -> bool {
        false
    }

    /// Whether a node holding this widget is a modal: while it is in the tree, focus and
    /// keys are confined to its subtree (see [`Node::active_modal`]).
    fn traps_focus(&self) -> bool {
        false
    }

    /// Handles a key while focused; `Some(msg)` consumes the key.
    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        let _ = key;
        None
    }

    /// Whether this widget edits text. While it has focus it is the *text owner*: printable
    /// keys and pastes reach it before anything else (see [`route`](crate::keys::route)).
    fn owns_text(&self) -> bool {
        false
    }

    /// Handles a bracketed paste while this widget is the text owner (or focused).
    /// `None` lets the runtime feed `text` to [`on_key`](Self::on_key) one char at a time.
    fn on_paste(&self, text: &str) -> Option<M> {
        let _ = text;
        None
    }

    /// Handles a mouse event over this node, or one it captured with a button press (drag
    /// and release go to the node the press hit). `None` bubbles it to the nearest ancestor
    /// with an id. See [`Mouse`].
    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        let _ = ev;
        None
    }
}

/// What a [`Node`] is.
pub enum NodeKind<M> {
    /// A vertical stack.
    Col(Vec<Node<M>>),
    /// A horizontal stack.
    Row(Vec<Node<M>>),
    /// A widget.
    Leaf(Box<dyn Widget<M>>),
}

/// Where an [`overlay`](Node::overlay) node sits inside its parent's inner rect.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[non_exhaustive]
pub enum Placement {
    /// Centered.
    Center,
    /// Against the bottom-right corner.
    BottomRight,
    /// At this offset from the host's top-left corner (`x`, `y` cells), moved back so the
    /// whole node stays inside the host. For a context menu at the pointer.
    At(u16, u16),
}

/// Key handler of a trapping container (see [`Node::trap`]).
pub(crate) type KeyFn<M> = Rc<dyn Fn(&KeyEvent) -> Option<M>>;

/// Mouse handler of a container (see [`Node::on_mouse`]).
pub(crate) type MouseFn<M> = Rc<dyn Fn(&Mouse) -> Option<M>>;

/// A view-tree node: a container or a leaf widget, its classes and an optional focus id.
pub struct Node<M = ()> {
    kind: NodeKind<M>,
    classes: String,
    style: Result<Rc<ClassStyle>, ClassError>,
    id: Option<String>,
    title: Option<String>,
    overlay: Option<Placement>,
    trap: Option<KeyFn<M>>,
    text: Option<KeyFn<M>>,
    mouse: Option<MouseFn<M>>,
}

impl<M> fmt::Debug for Node<M> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut d = f.debug_struct("Node");
        match &self.kind {
            NodeKind::Col(c) => d.field("col", c),
            NodeKind::Row(c) => d.field("row", c),
            NodeKind::Leaf(_) => d.field("leaf", &()),
        };
        d.field("classes", &self.classes)
            .field("id", &self.id)
            .finish()
    }
}

impl<M> Node<M> {
    fn new(kind: NodeKind<M>, classes: &str) -> Self {
        Self {
            kind,
            classes: classes.to_owned(),
            style: parse_cached(classes),
            id: None,
            title: None,
            overlay: None,
            trap: None,
            text: None,
            mouse: None,
        }
    }

    /// A leaf node holding `widget`, styled by `class`.
    ///
    /// ```
    /// use cascivo_tui::node::{Node, Widget};
    /// use cascivo_tui::layout::RenderCx;
    /// use ratatui::{buffer::Buffer, layout::Rect};
    ///
    /// struct Dot;
    /// impl<M> Widget<M> for Dot {
    ///     fn render(&self, area: Rect, buf: &mut Buffer, _: &RenderCx<'_>) {
    ///         buf[(area.x, area.y)].set_symbol("•");
    ///     }
    /// }
    /// let n: Node = Node::leaf("w-1", Dot);
    /// assert_eq!(n.classes(), "w-1");
    /// ```
    pub fn leaf(class: &str, widget: impl Widget<M> + 'static) -> Self {
        Self::new(NodeKind::Leaf(Box::new(widget)), class)
    }

    /// Appends classes (the combined string is re-parsed; later tokens win).
    #[must_use]
    pub fn class(mut self, class: &str) -> Self {
        if !class.trim().is_empty() {
            if !self.classes.is_empty() {
                self.classes.push(' ');
            }
            self.classes.push_str(class);
            self.style = parse_cached(&self.classes);
        }
        self
    }

    /// Sets the focus id.
    #[must_use]
    pub fn id(mut self, id: &str) -> Self {
        self.id = Some(id.to_owned());
        self
    }

    /// Sets a title drawn on the top border (needs a `border` class to show).
    #[must_use]
    pub fn title(mut self, title: &str) -> Self {
        self.title = Some(title.to_owned());
        self
    }

    /// Takes this node out of its parent's flow and paints it after the parent's other
    /// children, over them, in the parent's inner rect at `placement`. It is cleared first,
    /// sized to its natural size (or `w-*`/`h-*`), and shrunk to fit; it never joins the
    /// parent's layout, so the rest of the tree is laid out as if it were absent.
    #[must_use]
    pub fn overlay(mut self, placement: Placement) -> Self {
        self.overlay = Some(placement);
        self
    }

    /// The overlay placement, if this node is an overlay.
    pub fn placement(&self) -> Option<Placement> {
        self.overlay
    }

    /// Makes this node a modal root (like a leaf whose widget
    /// [`traps_focus`](Widget::traps_focus), but its whole subtree joins the trapped ring).
    /// `on_key` runs for keys the focused widget did not take, before the app keymap is
    /// skipped (see [`dispatch`](crate::keys::dispatch)).
    #[must_use]
    pub fn trap(mut self, on_key: impl Fn(&KeyEvent) -> Option<M> + 'static) -> Self {
        self.trap = Some(Rc::new(on_key));
        self
    }

    /// Makes this node the *text owner* even without focus: printable keys (no Ctrl/Alt,
    /// Shift allowed) and pastes go to `on_key` before the focused widget, so a list can keep
    /// the arrows while a filter field shown above it takes the typing. Non-printable keys
    /// (Esc, Enter, Tab, arrows, Backspace, …) reach it only after the focused widget, the
    /// modal or app keymap and focus movement declined them. The last owner in tree order
    /// wins; under a modal only owners inside it count. See [`route`](crate::keys::route).
    #[must_use]
    pub fn owns_text(mut self, on_key: impl Fn(&KeyEvent) -> Option<M> + 'static) -> Self {
        self.text = Some(Rc::new(on_key));
        self
    }

    /// Handles mouse events that hit this node (it needs an [`id`](Self::id) to be hit) and
    /// were not taken by a descendant. A leaf's widget [`on_mouse`](Widget::on_mouse) runs
    /// first.
    #[must_use]
    pub fn on_mouse(mut self, f: impl Fn(&Mouse) -> Option<M> + 'static) -> Self {
        self.mouse = Some(Rc::new(f));
        self
    }

    /// The border title, if any.
    pub fn border_title(&self) -> Option<&str> {
        self.title.as_deref()
    }

    /// The node's kind.
    pub fn kind(&self) -> &NodeKind<M> {
        &self.kind
    }

    /// The class string as written.
    pub fn classes(&self) -> &str {
        &self.classes
    }

    /// The parsed classes, or the parse error.
    pub fn style(&self) -> Result<&ClassStyle, &ClassError> {
        self.style.as_deref()
    }

    /// The focus id, if any.
    pub fn focus_id(&self) -> Option<&str> {
        self.id.as_deref()
    }

    /// Whether this node joins the focus ring: it has an id and is a container or a
    /// [`focusable`](Widget::focusable) widget.
    pub fn is_focusable(&self) -> bool {
        self.id.is_some()
            && match &self.kind {
                NodeKind::Leaf(w) => w.focusable(),
                _ => true,
            }
    }

    /// Children of a container; empty for a leaf.
    pub fn children(&self) -> &[Node<M>] {
        match &self.kind {
            NodeKind::Col(c) | NodeKind::Row(c) => c,
            NodeKind::Leaf(_) => &[],
        }
    }

    /// The first node in tree order whose id is `id`.
    pub fn find(&self, id: &str) -> Option<&Self> {
        if self.id.as_deref() == Some(id) {
            return Some(self);
        }
        self.children().iter().find_map(|c| c.find(id))
    }

    /// The active modal: the last node in tree (pre-order) order whose leaf widget
    /// [`traps_focus`](Widget::traps_focus). Descendants follow their ancestors, so a modal
    /// opened inside another wins; among siblings the later one wins. The modal widget's
    /// node is the subtree root (its own `id`, if any, joins the trapped ring).
    pub fn active_modal(&self) -> Option<&Self> {
        let inner = self.children().iter().rev().find_map(Self::active_modal);
        inner.or_else(|| match &self.kind {
            _ if self.trap.is_some() => Some(self),
            NodeKind::Leaf(w) if w.traps_focus() => Some(self),
            _ => None,
        })
    }

    /// The text owner in this subtree: the last node in tree order made one with
    /// [`owns_text`](Self::owns_text). (A focused widget whose
    /// [`Widget::owns_text`] is true is the owner too; [`route`](crate::keys::route) checks
    /// that first.)
    pub fn text_owner(&self) -> Option<&Self> {
        let inner = self.children().iter().rev().find_map(Self::text_owner);
        inner.or_else(|| self.text.as_ref().map(|_| self))
    }

    /// Whether this node owns typed text: [`owns_text`](Self::owns_text) or a leaf widget
    /// whose [`Widget::owns_text`] is true.
    pub fn is_text_owner(&self) -> bool {
        self.text.is_some() || matches!(&self.kind, NodeKind::Leaf(w) if w.owns_text())
    }

    /// Routes a key to this node as text owner: its [`owns_text`](Self::owns_text) handler,
    /// else [`on_key`](Self::on_key).
    pub fn on_text_key(&self, key: &KeyEvent) -> Option<M> {
        match &self.text {
            Some(f) => f(key),
            None => self.on_key(key),
        }
    }

    /// Routes a paste to this node's leaf widget ([`Widget::on_paste`]).
    pub fn on_paste(&self, text: &str) -> Option<M> {
        match &self.kind {
            NodeKind::Leaf(w) => w.on_paste(text),
            _ => None,
        }
    }

    /// Routes a mouse event to this node: the leaf widget's [`Widget::on_mouse`], then the
    /// [`on_mouse`](Self::on_mouse) handler.
    pub fn handle_mouse(&self, ev: &Mouse) -> Option<M> {
        let w = match &self.kind {
            NodeKind::Leaf(w) => w.on_mouse(ev),
            _ => None,
        };
        w.or_else(|| self.mouse.as_ref().and_then(|f| f(ev)))
    }

    /// The nodes from this one down to the node with id `id`, both included; empty when
    /// `id` is not in the subtree.
    pub fn path(&self, id: &str) -> Vec<&Self> {
        if self.id.as_deref() == Some(id) {
            return vec![self];
        }
        for c in self.children() {
            let mut p = c.path(id);
            if !p.is_empty() {
                p.insert(0, self);
                return p;
            }
        }
        Vec::new()
    }

    /// Routes a key to this node's widget ([`Widget::on_key`]) or, for a [`trap`](Self::trap)
    /// root, its handler; `None` for other containers.
    pub fn on_key(&self, key: &KeyEvent) -> Option<M> {
        if let Some(f) = &self.trap {
            return f(key);
        }
        match &self.kind {
            NodeKind::Leaf(w) => w.on_key(key),
            _ => None,
        }
    }
}

/// A vertical stack.
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// let n: Node = col("gap-1 p-1 border", [text("a").into(), spacer()]);
/// assert_eq!(n.children().len(), 2);
/// ```
pub fn col<M>(class: &str, children: impl Into<Vec<Node<M>>>) -> Node<M> {
    Node::new(NodeKind::Col(children.into()), class)
}

/// A horizontal stack.
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// let n: Node = row("justify-between", vec![text("left").into(), text("right").into()]);
/// assert!(n.style().is_ok());
/// ```
pub fn row<M>(class: &str, children: impl Into<Vec<Node<M>>>) -> Node<M> {
    Node::new(NodeKind::Row(children.into()), class)
}

struct Empty;

impl<M> Widget<M> for Empty {
    fn render(&self, _: Rect, _: &mut Buffer, _: &RenderCx<'_>) {}
}

/// An empty leaf that grows (`grow`) to push siblings apart.
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// let n: Node = spacer();
/// assert_eq!(n.style().unwrap().grow, Some(1));
/// ```
pub fn spacer<M>() -> Node<M> {
    Node::leaf("grow", Empty)
}

/// A text leaf under construction; converts into a [`Node`] with `.into()`.
#[derive(Debug, Clone)]
pub struct Text {
    content: String,
    classes: String,
}

/// A text leaf. Default flow is `wrap`; `truncate` cuts with `…`, `nowrap` cuts without.
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// let n: Node = text("hi").bold().muted().into();
/// assert_eq!(n.classes(), "bold text-muted");
/// ```
pub fn text(s: impl Into<String>) -> Text {
    Text {
        content: s.into(),
        classes: String::new(),
    }
}

impl Text {
    /// Appends classes.
    #[must_use]
    pub fn class(mut self, class: &str) -> Self {
        if !class.trim().is_empty() {
            if !self.classes.is_empty() {
                self.classes.push(' ');
            }
            self.classes.push_str(class);
        }
        self
    }

    /// Adds `bold`.
    #[must_use]
    pub fn bold(self) -> Self {
        self.class("bold")
    }

    /// Adds `text-muted`.
    #[must_use]
    pub fn muted(self) -> Self {
        self.class("text-muted")
    }
}

impl<M> From<Text> for Node<M> {
    fn from(t: Text) -> Self {
        Node::leaf(&t.classes, TextWidget(t.content))
    }
}

struct TextWidget(String);

pub(crate) fn str_width(s: &str) -> usize {
    Span::raw(s).width()
}

/// Cuts `line` to `max` columns, ending in `…` when anything was cut.
pub(crate) fn truncate(line: &str, max: usize) -> String {
    if str_width(line) <= max {
        return line.to_owned();
    }
    let mut out = String::new();
    let mut w = 0;
    let mut buf = [0u8; 4];
    for ch in line.chars() {
        let cw = str_width(ch.encode_utf8(&mut buf));
        if w + cw + 1 > max {
            break;
        }
        out.push(ch);
        w += cw;
    }
    if max > 0 {
        out.push('…');
    }
    out
}

/// A line's leading whitespace as columns, and the rest.
fn split_indent(line: &str) -> (usize, &str) {
    let body = line.trim_start();
    (str_width(&line[..line.len() - body.len()]), body)
}

/// Rows `text` takes when word-wrapped to `width` cells, matching `Paragraph` with
/// `Wrap { trim: true }`: whitespace runs stay between words on a line and are dropped at a
/// break; a word wider than the line is split. At least 1 (an empty text still takes a row).
pub(crate) fn wrapped_lines(text: &str, width: usize) -> usize {
    if width == 0 || width == usize::from(u16::MAX) {
        return text.lines().count().max(1);
    }
    let mut rows = 0;
    for line in text.lines() {
        rows += 1;
        // The indent is kept on every wrapped row, so the body wraps in what is left.
        let (indent, line) = split_indent(line);
        let width = width.saturating_sub(indent).max(1);
        let mut used = 0;
        let mut pending_ws = 0;
        let mut chars = line.chars().peekable();
        while chars.peek().is_some() {
            let ws = chars.clone().take_while(|c| c.is_whitespace()).count();
            if ws > 0 {
                // Ratatui keeps a line's leading whitespace until it has to break.
                let w: usize = chars
                    .by_ref()
                    .take(ws)
                    .map(|c| str_width(c.encode_utf8(&mut [0; 4])))
                    .sum();
                // Leading whitespace is ignored (ratatui's handling of it varies with width).
                if used > 0 {
                    pending_ws += w;
                }
                continue;
            }
            let word: Vec<usize> = chars
                .clone()
                .take_while(|c| !c.is_whitespace())
                .map(|c| str_width(c.encode_utf8(&mut [0; 4])))
                .collect();
            chars.by_ref().take(word.len()).for_each(drop);
            let ww: usize = word.iter().sum();
            if used + pending_ws + ww <= width {
                used += pending_ws + ww;
            } else if ww <= width {
                rows += 1;
                used = ww;
            } else {
                // Overlong word: fills rows of `width`, remainder starts the last one.
                if used > 0 {
                    rows += 1;
                }
                used = 0;
                for cw in word {
                    if used + cw > width {
                        rows += 1;
                        used = 0;
                    }
                    used += cw;
                }
            }
            pending_ws = 0;
        }
    }
    rows.max(1)
}

impl TextWidget {
    /// Wrap with leading whitespace kept: each source line wraps in the width left after its
    /// indent, and every row of it starts at the indent.
    fn render_indented(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>, align: Alignment) {
        let mut y = area.y;
        let end = area.y.saturating_add(area.height);
        for line in self.0.lines() {
            if y >= end {
                break;
            }
            let (indent, body) = split_indent(line);
            let indent = u16::try_from(indent)
                .unwrap_or(u16::MAX)
                .min(area.width.saturating_sub(1));
            let rows = u16::try_from(wrapped_lines(line, usize::from(area.width))).unwrap_or(1);
            let rect = Rect::new(area.x + indent, y, area.width - indent, rows.min(end - y));
            Paragraph::new(body)
                .wrap(Wrap { trim: true })
                .style(cx.style())
                .alignment(align)
                .render(rect, buf);
            y = y.saturating_add(rows);
        }
    }
}

impl<M> Widget<M> for TextWidget {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let align = match cx.class.align {
            Some(TextAlign::Center) => Alignment::Center,
            Some(TextAlign::Right) => Alignment::Right,
            _ => Alignment::Left,
        };
        let flow = cx.class.flow.unwrap_or(Flow::Wrap);
        if flow == Flow::Wrap && self.0.lines().any(|l| l.starts_with(char::is_whitespace)) {
            self.render_indented(area, buf, cx, align);
            return;
        }
        let p = if flow == Flow::Truncate {
            let lines: Vec<Line<'_>> = self
                .0
                .lines()
                .map(|l| Line::raw(truncate(l, usize::from(area.width))))
                .collect();
            Paragraph::new(RText::from(lines))
        } else {
            Paragraph::new(self.0.as_str())
        };
        let p = if flow == Flow::Wrap {
            p.wrap(Wrap { trim: true })
        } else {
            p
        };
        p.style(cx.style()).alignment(align).render(area, buf);
    }

    fn intrinsic_in(&self, axis: Direction, width: u16, cs: &ClassStyle) -> u16 {
        if axis == Direction::Vertical && cs.flow.unwrap_or(Flow::Wrap) == Flow::Wrap {
            let n = wrapped_lines(&self.0, usize::from(width));
            return u16::try_from(n).unwrap_or(u16::MAX);
        }
        Widget::<M>::intrinsic(self, axis)
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        let n = match axis {
            Direction::Horizontal => self.0.lines().map(str_width).max().unwrap_or(0),
            Direction::Vertical => self.0.lines().count().max(1),
        };
        u16::try_from(n).unwrap_or(u16::MAX)
    }
}

/// Driving a node from a host's own event loop, without [`App`](crate::App): the runtime
/// computes the caret and the mouse area from its last render; these compute them for one
/// node and the rect it is drawn into.
impl<M> Node<M> {
    /// Where this node puts the hardware cursor when drawn focused into `area` (its outer
    /// rect, border and padding included), or `None` when it asks for none. The node is drawn
    /// into a scratch buffer as if focused, id or not (draw it into the same `area` in your
    /// frame, so a scrolling text widget agrees on its view). Call it on the text node
    /// itself: a container's children are not drawn focused.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::textarea;
    /// use ratatui::layout::Rect;
    ///
    /// let n: Node<String> = textarea("ab\ncd", "", |s| s).class("h-3 border").into();
    /// assert_eq!(n.cursor_at(Rect::new(10, 5, 8, 5)), Some((13, 7)));
    /// ```
    pub fn cursor_at(&self, area: Rect) -> Option<(u16, u16)> {
        let mut buf = Buffer::empty(area);
        let theme = crate::theme::Theme::default();
        crate::layout::render_root_focused(self, area, &mut buf, &theme)
            .ok()?
            .cursor
    }

    /// The rect inside this node's border and padding when drawn into `area` (base classes;
    /// `narrow:` variants are not applied): the [`Mouse::area`] its widget expects.
    pub fn inner_area(&self, area: Rect) -> Rect {
        let Ok(cs) = self.style() else {
            return area;
        };
        let b = cs.borders.unwrap_or(ratatui::widgets::Borders::NONE);
        let side = |on: bool, pad: Option<u16>| u16::from(on).saturating_add(pad.unwrap_or(0));
        let p = cs.padding;
        let l = side(b.contains(ratatui::widgets::Borders::LEFT), p.left);
        let r = side(b.contains(ratatui::widgets::Borders::RIGHT), p.right);
        let t = side(b.contains(ratatui::widgets::Borders::TOP), p.top);
        let bo = side(b.contains(ratatui::widgets::Borders::BOTTOM), p.bottom);
        Rect::new(
            area.x.saturating_add(l),
            area.y.saturating_add(t),
            area.width.saturating_sub(l.saturating_add(r)),
            area.height.saturating_sub(t.saturating_add(bo)),
        )
    }

    /// [`handle_mouse`](Self::handle_mouse) for a node drawn into `area` (its outer rect):
    /// sets [`Mouse::area`] to [`inner_area`](Self::inner_area) first, so a host loop can pass
    /// the terminal's column and row as they are.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::events::Mouse;
    /// use cascivo_tui::widgets::{TextCursor, textarea};
    /// use ratatui::crossterm::event::{MouseButton, MouseEventKind};
    /// use ratatui::layout::Rect;
    ///
    /// let c = TextCursor::default();
    /// let n: Node<String> = textarea("hello", "", |s| s).cursor(&c).class("border").into();
    /// let area = Rect::new(0, 0, 10, 3);
    /// let click = Mouse::new(MouseEventKind::Down(MouseButton::Left), 3, 1, Rect::default());
    /// assert_eq!(n.handle_mouse_in(click, area), Some("hello".into()));
    /// assert_eq!(c.get(), Some(2));
    /// ```
    pub fn handle_mouse_in(&self, mut ev: Mouse, area: Rect) -> Option<M> {
        ev.area = self.inner_area(area);
        self.handle_mouse(&ev)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn class_appends_and_reparses() {
        let n: Node = col("p-1", []).class("bold").class("");
        assert_eq!(n.classes(), "p-1 bold");
        assert!(
            n.style()
                .unwrap()
                .modifiers
                .contains(ratatui::style::Modifier::BOLD)
        );
    }

    #[test]
    fn bad_class_is_kept() {
        let n: Node = row("bg-primary", []);
        assert_eq!(n.style().unwrap_err().token, "bg-primary");
        let n: Node = row("", []).class("nope");
        assert!(n.style().is_err());
    }

    #[test]
    fn find_and_focusable() {
        let n: Node = col("", [text("a").into(), row("", []).id("r")]).id("c");
        assert!(n.is_focusable());
        assert!(n.find("r").is_some_and(Node::is_focusable));
        let t: Node = Node::from(text("x")).id("t");
        assert!(!t.is_focusable());
        assert!(n.find("zz").is_none());
    }

    #[test]
    fn truncate_ellipsis() {
        assert_eq!(truncate("hello", 5), "hello");
        assert_eq!(truncate("hello world", 6), "hello…");
        assert_eq!(truncate("hello", 1), "…");
        assert_eq!(truncate("hello", 0), "");
    }

    #[test]
    fn wrapped_text_keeps_indent_on_every_row() {
        assert_eq!(wrapped_lines("    aaaa bbbb", 8), 2);
        assert_eq!(wrapped_lines("  ab\n    cd ef", 6), 3);
        let n: Node = text("  aa bb cc").into();
        let area = Rect::new(0, 0, 7, 2);
        let mut buf = Buffer::empty(area);
        crate::layout::render(&n, area, &mut buf, &crate::theme::Theme::default(), None).unwrap();
        let row = |y| (0..7).map(|x| buf[(x, y)].symbol()).collect::<String>();
        assert_eq!((row(0), row(1)), ("  aa bb".into(), "  cc   ".into()));
    }

    #[test]
    fn text_intrinsic() {
        let w = TextWidget("ab\nlonger".into());
        assert_eq!(Widget::<()>::intrinsic(&w, Direction::Horizontal), 6);
        assert_eq!(Widget::<()>::intrinsic(&w, Direction::Vertical), 2);
    }

    #[test]
    fn host_loop_cursor_mouse_and_paste() {
        use crate::widgets::{TextCursor, input, textarea};
        use ratatui::crossterm::event::{MouseButton, MouseEventKind};
        let c = TextCursor::default();
        // No id: still drawn focused, so the caret is reported.
        let n: Node<String> = textarea("ab\ncd", "", |s| s)
            .cursor(&c)
            .class("h-3 border px-1")
            .into();
        let area = Rect::new(2, 1, 10, 5);
        // Border + px-1: text starts at (4, 2); caret after "cd" on the second row.
        assert_eq!(n.inner_area(area), Rect::new(4, 2, 6, 3));
        assert_eq!(n.cursor_at(area), Some((6, 3)));
        // A click at screen (5, 2) is column 1 of the first row.
        let click = Mouse::new(
            MouseEventKind::Down(MouseButton::Left),
            5,
            2,
            Rect::default(),
        );
        assert_eq!(n.handle_mouse_in(click, area), Some("ab\ncd".into()));
        assert_eq!(c.get(), Some(1));
        assert_eq!(n.cursor_at(area), Some((5, 2)));
        assert_eq!(n.on_paste("X"), Some("aXb\ncd".into()));
        // Not a text widget: no caret; a container is not focused through its root.
        let t: Node<String> = text("hi").into();
        assert_eq!(t.cursor_at(area), None);
        let wrap: Node<String> = col("", [input("v", "", |s| s).into()]);
        assert_eq!(wrap.cursor_at(area), None);
        // A bad class: no caret, area unchanged.
        let bad: Node<String> = text("x").class("nope").into();
        assert_eq!(bad.cursor_at(area), None);
        assert_eq!(bad.inner_area(area), area);
    }
}
