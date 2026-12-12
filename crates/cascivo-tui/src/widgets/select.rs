use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::support::{Scroll, plain, pressed};
use crate::class::Role;
use crate::events::Mouse;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width, truncate};

/// A dropdown under construction; converts into a [`Node`] with `.into()` or [`Select::id`].
pub struct Select<M> {
    items: Vec<String>,
    value: Option<usize>,
    placeholder: String,
    on_choose: Rc<dyn Fn(usize) -> M>,
    open: bool,
    on_toggle: Option<Rc<dyn Fn(bool) -> M>>,
    highlight: Option<usize>,
    on_highlight: Option<Rc<dyn Fn(usize) -> M>>,
    scroll: Scroll,
    class: String,
}

/// A dropdown choice: one line showing the chosen item (or the muted placeholder) and `▾`;
/// when open the options unfold below it (the node grows to `1 + items` rows, so give it
/// room or a `h-N` class and it scrolls).
///
/// The app owns all state: the chosen `value`, whether it is [`open`](Select::open) and the
/// [`highlight`](Select::highlight). Closed: Enter, Space, Up or Down emit `on_toggle(true)`.
/// Open: Up/Down/`j`/`k` emit `on_highlight(i)` (clamped, no wrap; without a highlight
/// handler they emit `on_choose` straight away), Enter or Space emit `on_choose(highlight)`,
/// Esc emits `on_toggle(false)`. Typically the app closes the dropdown in its `on_choose`
/// handler.
///
/// Mouse: a click on the first line toggles; a click on an option emits `on_choose(i)`; the
/// wheel moves the highlight. A click outside does not close it (the widget never sees it):
/// close it from [`App::mouse`](crate::App::mouse) if you want that.
///
/// The node only joins the focus ring once it has an id.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::select;
///
/// let items = vec!["red".to_owned(), "green".to_owned()];
/// let n: Node<usize> = select(items, Some(1), |i| i).open(true, |_| 0).id("c");
/// assert_eq!(render_to_string(&n, 12, 3).unwrap(), "green ▴\n  red\n› green ✓");
/// ```
pub fn select<M>(
    items: Vec<String>,
    value: Option<usize>,
    on_choose: impl Fn(usize) -> M + 'static,
) -> Select<M> {
    Select {
        items,
        value,
        placeholder: "Select…".to_owned(),
        on_choose: Rc::new(on_choose),
        open: false,
        on_toggle: None,
        highlight: None,
        on_highlight: None,
        scroll: Scroll::default(),
        class: String::new(),
    }
}

impl<M> Select<M> {
    /// Whether the options are showing, and the message that opens (`true`) or closes
    /// (`false`) them. Without it the select never opens.
    #[must_use]
    pub fn open(mut self, open: bool, on_toggle: impl Fn(bool) -> M + 'static) -> Self {
        self.open = open;
        self.on_toggle = Some(Rc::new(on_toggle));
        self
    }

    /// The highlighted option while open (default: the chosen one, else the first) and the
    /// message that moves it.
    #[must_use]
    pub fn highlight(mut self, at: usize, on_highlight: impl Fn(usize) -> M + 'static) -> Self {
        self.highlight = Some(at);
        self.on_highlight = Some(Rc::new(on_highlight));
        self
    }

    /// Text shown while nothing is chosen.
    #[must_use]
    pub fn placeholder(mut self, text: &str) -> Self {
        text.clone_into(&mut self.placeholder);
        self
    }

    /// Keeps the option scroll window in `scroll` (see [`Scroll`]).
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

impl<M: 'static> From<Select<M>> for Node<M> {
    fn from(s: Select<M>) -> Self {
        let class = format!("bg-surface2 focus:bg-surface {}", s.class);
        let hl = s
            .highlight
            .or(s.value)
            .unwrap_or(0)
            .min(s.items.len().saturating_sub(1));
        Node::leaf(
            class.trim(),
            SelectW {
                items: s.items,
                value: s.value,
                placeholder: s.placeholder,
                on_choose: s.on_choose,
                open: s.open,
                on_toggle: s.on_toggle,
                hl,
                on_highlight: s.on_highlight,
                scroll: s.scroll,
            },
        )
    }
}

struct SelectW<M> {
    items: Vec<String>,
    value: Option<usize>,
    placeholder: String,
    on_choose: Rc<dyn Fn(usize) -> M>,
    open: bool,
    on_toggle: Option<Rc<dyn Fn(bool) -> M>>,
    hl: usize,
    on_highlight: Option<Rc<dyn Fn(usize) -> M>>,
    scroll: Scroll,
}

impl<M> SelectW<M> {
    fn toggle(&self, open: bool) -> Option<M> {
        self.on_toggle.as_ref().map(|f| f(open))
    }

    fn step(&self, to: usize) -> M {
        match &self.on_highlight {
            Some(f) => f(to),
            None => (self.on_choose)(to),
        }
    }
}

impl<M> Widget<M> for SelectW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let room = usize::from(area.width);
        let (label, style) = match self.value.and_then(|i| self.items.get(i)) {
            Some(s) => (s.as_str(), base),
            None => (
                self.placeholder.as_str(),
                base.fg(cx.theme.color(Role::Muted)),
            ),
        };
        let arrow = if self.open { "▴" } else { "▾" };
        let head = truncate(label, room.saturating_sub(2));
        buf.set_stringn(area.x, area.y, &head, room, style);
        let ax = area.x + u16::try_from(str_width(&head) + 1).unwrap_or(0);
        if ax < area.x + area.width {
            buf.set_stringn(ax, area.y, arrow, 1, base);
        }
        if cx.state.focused {
            buf.set_style(Rect::new(area.x, area.y, area.width, 1), Modifier::REVERSED);
        }
        if !self.open || self.items.is_empty() {
            return;
        }
        let rows = usize::from(area.height).saturating_sub(1);
        let off = self.scroll.follow(self.hl, self.items.len(), rows);
        for (r, (i, item)) in self
            .items
            .iter()
            .enumerate()
            .skip(off)
            .take(rows)
            .enumerate()
        {
            let y = area.y + 1 + u16::try_from(r).unwrap_or(0);
            let mut st = base;
            let prefix = if i == self.hl {
                st = st
                    .bg(cx.theme.color(Role::Selection))
                    .add_modifier(Modifier::BOLD);
                "› "
            } else {
                "  "
            };
            buf.set_style(Rect::new(area.x, y, area.width, 1), st);
            let mark = if self.value == Some(i) { " ✓" } else { "" };
            let line = truncate(&format!("{prefix}{item}{mark}"), room);
            buf.set_stringn(area.x, y, &line, room, st);
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        let n = match axis {
            Direction::Vertical => 1 + if self.open { self.items.len() } else { 0 },
            Direction::Horizontal => self
                .items
                .iter()
                .map(|s| str_width(s) + 4)
                .max()
                .unwrap_or(0)
                .max(str_width(&self.placeholder) + 2),
        };
        u16::try_from(n).unwrap_or(u16::MAX)
    }

    fn focusable(&self) -> bool {
        true
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        if !pressed(key) || !plain(key) {
            return None;
        }
        let last = self.items.len().checked_sub(1)?;
        if !self.open {
            return match key.code {
                KeyCode::Enter | KeyCode::Char(' ') | KeyCode::Up | KeyCode::Down => {
                    self.toggle(true)
                }
                _ => None,
            };
        }
        match key.code {
            KeyCode::Down | KeyCode::Char('j') => Some(self.step((self.hl + 1).min(last))),
            KeyCode::Up | KeyCode::Char('k') => Some(self.step(self.hl.saturating_sub(1))),
            KeyCode::Enter | KeyCode::Char(' ') => Some((self.on_choose)(self.hl)),
            KeyCode::Esc => self.toggle(false),
            _ => None,
        }
    }

    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        if let Some(w) = ev.wheel() {
            if !self.open || self.items.is_empty() {
                return None;
            }
            let to = if w > 0 {
                (self.hl + 1).min(self.items.len() - 1)
            } else {
                self.hl.saturating_sub(1)
            };
            return Some(self.step(to));
        }
        if !ev.is_click() {
            return None;
        }
        let (_, y) = ev.local()?;
        if y == 0 {
            return self.toggle(!self.open);
        }
        if !self.open {
            return None;
        }
        let i = self.scroll.offset() + usize::from(y) - 1;
        (i < self.items.len()).then(|| (self.on_choose)(i))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;
    use ratatui::crossterm::event::{KeyModifiers, MouseButton, MouseEventKind};

    #[derive(Debug, PartialEq)]
    enum Msg {
        Choose(usize),
        Open(bool),
        Hl(usize),
    }

    fn key(code: KeyCode) -> KeyEvent {
        KeyEvent::new(code, KeyModifiers::NONE)
    }

    fn node(open: bool, value: Option<usize>, hl: Option<usize>) -> Node<Msg> {
        let mut s = select(
            vec!["red".into(), "green".into(), "blue".into()],
            value,
            Msg::Choose,
        )
        .open(open, Msg::Open);
        if let Some(h) = hl {
            s = s.highlight(h, Msg::Hl);
        }
        s.id("s")
    }

    #[test]
    fn renders_closed_placeholder_and_open() {
        assert_eq!(
            render_to_string(&node(false, None, None), 12, 1).unwrap(),
            "Select… ▾"
        );
        assert_eq!(
            render_to_string(&node(true, Some(0), Some(2)), 12, 4).unwrap(),
            "red ▴\n  red ✓\n  green\n› blue"
        );
    }

    #[test]
    fn closed_keys_open() {
        let n = node(false, None, None);
        for c in [
            KeyCode::Enter,
            KeyCode::Char(' '),
            KeyCode::Down,
            KeyCode::Up,
        ] {
            assert_eq!(n.on_key(&key(c)), Some(Msg::Open(true)));
        }
        assert_eq!(n.on_key(&key(KeyCode::Esc)), None);
    }

    #[test]
    fn open_keys_move_choose_close() {
        let n = node(true, Some(0), Some(1));
        assert_eq!(n.on_key(&key(KeyCode::Down)), Some(Msg::Hl(2)));
        assert_eq!(n.on_key(&key(KeyCode::Char('k'))), Some(Msg::Hl(0)));
        assert_eq!(n.on_key(&key(KeyCode::Enter)), Some(Msg::Choose(1)));
        assert_eq!(n.on_key(&key(KeyCode::Esc)), Some(Msg::Open(false)));
        let end = node(true, None, Some(2));
        assert_eq!(end.on_key(&key(KeyCode::Down)), Some(Msg::Hl(2)));
        // No highlight handler: arrows choose directly.
        let plain = node(true, Some(0), None);
        assert_eq!(plain.on_key(&key(KeyCode::Down)), Some(Msg::Choose(1)));
    }

    #[test]
    fn mouse_toggles_and_chooses() {
        let n = node(true, None, None);
        let at = Rect::new(0, 0, 12, 4);
        let click = |y| Mouse::new(MouseEventKind::Down(MouseButton::Left), 2, y, at);
        assert_eq!(n.handle_mouse(&click(0)), Some(Msg::Open(false)));
        assert_eq!(n.handle_mouse(&click(2)), Some(Msg::Choose(1)));
        assert_eq!(n.handle_mouse(&click(9)), None);
        let closed = node(false, None, None);
        assert_eq!(closed.handle_mouse(&click(0)), Some(Msg::Open(true)));
        assert_eq!(closed.handle_mouse(&click(2)), None);
    }
}
