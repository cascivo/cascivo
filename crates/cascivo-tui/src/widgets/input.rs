use std::cell::Cell;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::graphemes::{bounds, clip, next, prev, snap, width};
use super::support::{plain, pressed};
use crate::class::Role;
use crate::events::Mouse;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width};

/// A text cursor the app can keep across frames, counted in `char`s.
///
/// Widgets are rebuilt on every `view`, so the cursor lives in the app: store one `Cursor`
/// and pass it to every build with [`Input::cursor`]. A fresh `Cursor` sits at the end of
/// the text. The widget moves it itself on Left/Right/Home/End and after edits; cloned
/// handles share one position.
///
/// ```
/// use cascivo_tui::widgets::Cursor;
///
/// let c = Cursor::default();
/// assert_eq!(c.get(), None); // at the end
/// c.set(2);
/// assert_eq!(c.get(), Some(2));
/// ```
#[derive(Debug, Clone, Default)]
pub struct Cursor(Rc<Cell<Option<usize>>>);

impl Cursor {
    /// The cursor position in chars, or `None` for the end of the text.
    pub fn get(&self) -> Option<usize> {
        self.0.get()
    }

    /// Puts the cursor before the `pos`-th char (clamped to the text when drawn or edited).
    pub fn set(&self, pos: usize) {
        self.0.set(Some(pos));
    }
}

/// A single-line text field under construction; converts into a [`Node`] with `.into()` or
/// [`Input::id`].
pub struct Input<M> {
    value: String,
    placeholder: String,
    on_change: Rc<dyn Fn(String) -> M>,
    on_submit: Option<M>,
    cursor: Cursor,
    max_bytes: Option<usize>,
    measure: Option<Measure>,
    class: String,
}

type Measure = Rc<dyn Fn(&str) -> usize>;

/// A single-line text field showing `value` (or the muted `placeholder` when empty).
///
/// Typing inserts at the cursor; Backspace/Delete remove the char before/at it; Left, Right,
/// Home and End move it. Every one of those keys emits `on_change(new_value)`; a pure cursor
/// move emits the unchanged value, so the app just stores whatever it receives. Editing is by
/// `char`, never splits a UTF-8 sequence, and skips keys held with Ctrl or Alt. A bracketed
/// paste arrives as one event: the text is inserted at the cursor in a single `on_change`
/// (control characters, newlines included, are dropped since the field is one line). Enter
/// emits [`on_submit`](Input::on_submit) if set; Tab and anything else pass through. A
/// focused input is the text owner, so printable keys and pastes reach it first.
///
/// Mouse: a left click moves the cursor to the clicked char (scroll and wide chars
/// accounted for) and emits `on_change` with the unchanged value so the app redraws. While
/// focused the input also asks for the terminal's hardware cursor at the cursor cell.
///
/// The node only joins the focus ring once it has an id. Focus shows the cursor cell
/// reversed, besides the `focus:` colours. Without [`Input::cursor`] the cursor is always at
/// the end, so Left/Right/Home/End do nothing visible.
///
/// ```
/// use cascivo_tui::prelude::*;
///
/// let n: Node<String> = input("héllo", "name", |s| s).id("name");
/// assert_eq!(render_to_string(&n, 10, 1).unwrap(), "héllo");
/// ```
pub fn input<M>(
    value: &str,
    placeholder: &str,
    on_change: impl Fn(String) -> M + 'static,
) -> Input<M> {
    Input {
        value: value.to_owned(),
        placeholder: placeholder.to_owned(),
        on_change: Rc::new(on_change),
        on_submit: None,
        cursor: Cursor::default(),
        max_bytes: None,
        measure: None,
        class: String::new(),
    }
}

impl<M> Input<M> {
    /// Emits a clone of `msg` on Enter.
    #[must_use]
    pub fn on_submit(mut self, msg: M) -> Self {
        self.on_submit = Some(msg);
        self
    }

    /// Keeps the cursor in `cursor` (see [`Cursor`]).
    #[must_use]
    pub fn cursor(mut self, cursor: &Cursor) -> Self {
        self.cursor = cursor.clone();
        self
    }

    /// Limits the value to `n` UTF-8 bytes: an insert that would exceed it is rejected (the
    /// unchanged value is emitted) and a paste is clipped to the room left. See
    /// [`byte_counter`](super::byte_counter) for a live counter.
    #[must_use]
    pub fn max_bytes(mut self, n: usize) -> Self {
        self.max_bytes = Some(n);
        self
    }

    /// Measures the value with `f` instead of counting UTF-8 bytes, for the limit set with
    /// [`max_bytes`](Input::max_bytes): use it when the stored form differs (JSON escapes,
    /// where `"` costs 2). `f` gets the whole value and must not shrink as it grows.
    #[must_use]
    pub fn max_by(mut self, f: impl Fn(&str) -> usize + 'static) -> Self {
        self.measure = Some(Rc::new(f));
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
        M: Clone + 'static,
    {
        Node::from(self).id(id)
    }
}

impl<M: Clone + 'static> From<Input<M>> for Node<M> {
    fn from(i: Input<M>) -> Self {
        let class = format!("h-1 bg-surface2 focus:bg-surface {}", i.class);
        Node::leaf(
            class.trim(),
            InputW {
                value: i.value,
                placeholder: i.placeholder,
                on_change: i.on_change,
                on_submit: i.on_submit,
                cursor: i.cursor,
                max_bytes: i.max_bytes,
                measure: i.measure,
            },
        )
    }
}

struct InputW<M> {
    value: String,
    placeholder: String,
    on_change: Rc<dyn Fn(String) -> M>,
    on_submit: Option<M>,
    cursor: Cursor,
    max_bytes: Option<usize>,
    measure: Option<Measure>,
}

/// First visible char so the cursor cell (at least one column) stays inside `room` columns.
fn scroll_start(chars: &[char], b: &[usize], at: usize, room: usize) -> usize {
    let mut start = 0;
    while start < at && width(&chars[start..at]) + 1 > room {
        start = next(b, start);
    }
    start
}

fn byte_at(s: &str, chars: usize) -> usize {
    s.char_indices().nth(chars).map_or(s.len(), |(b, _)| b)
}

/// Applies an editing/moving key to `value` with the cursor at `at` (in chars). Returns the
/// new value and cursor, or `None` when the key is not ours. Moves and deletes go by
/// grapheme cluster.
fn edit(value: &str, at: usize, key: &KeyEvent) -> Option<(String, usize)> {
    if !pressed(key) {
        return None;
    }
    let chars: Vec<char> = value.chars().collect();
    let b = bounds(&chars);
    let at = snap(&b, at.min(chars.len()));
    let n = chars.len();
    let mut v = value.to_owned();
    let to = match key.code {
        KeyCode::Char(c) if plain(key) => {
            v.insert(byte_at(value, at), c);
            at + 1
        }
        KeyCode::Backspace => {
            let from = prev(&b, at);
            v.replace_range(byte_at(value, from)..byte_at(value, at), "");
            from
        }
        KeyCode::Delete => {
            v.replace_range(byte_at(value, at)..byte_at(value, next(&b, at)), "");
            at
        }
        KeyCode::Left => prev(&b, at),
        KeyCode::Right => next(&b, at),
        KeyCode::Home => 0,
        KeyCode::End => n,
        _ => return None,
    };
    Some((v, to))
}

impl<M> InputW<M> {
    fn used(&self, s: &str) -> usize {
        self.measure.as_ref().map_or(s.len(), |f| f(s))
    }
}

impl<M: Clone> Widget<M> for InputW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let chars: Vec<char> = self.value.chars().collect();
        let b = bounds(&chars);
        let at = snap(
            &b,
            self.cursor
                .get()
                .map_or(chars.len(), |c| c.min(chars.len())),
        );
        let room = usize::from(area.width);
        let start = scroll_start(&chars, &b, at, room);
        if chars.is_empty() {
            let muted = base.fg(cx.theme.color(Role::Muted));
            buf.set_stringn(area.x, area.y, &self.placeholder, room, muted);
        } else {
            let shown: String = chars[start..].iter().collect();
            buf.set_stringn(area.x, area.y, &shown, room, base);
        }
        if cx.state.focused {
            let col = width(&chars[start..at]);
            let cw = if at < chars.len() {
                width(&chars[at..next(&b, at)]).max(1)
            } else {
                1
            };
            if let Ok(dx) = u16::try_from(col)
                && dx < area.width
            {
                let cw = u16::try_from(cw).unwrap_or(1).min(area.width - dx);
                cx.set_cursor(area.x + dx, area.y);
                buf.set_style(
                    Rect::new(area.x + dx, area.y, cw, 1),
                    base.add_modifier(Modifier::REVERSED),
                );
            }
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => 1,
            Direction::Horizontal => {
                u16::try_from(str_width(&self.value).max(str_width(&self.placeholder)) + 1)
                    .unwrap_or(u16::MAX)
            }
        }
    }

    fn focusable(&self) -> bool {
        true
    }

    fn owns_text(&self) -> bool {
        true
    }

    fn on_paste(&self, text: &str) -> Option<M> {
        let mut ins: Vec<char> = text.chars().filter(|c| !c.is_control()).collect();
        if ins.is_empty() {
            return None;
        }
        let n = self.value.chars().count();
        let at = self.cursor.get().map_or(n, |c| c.min(n));
        if let Some(m) = self.max_bytes {
            let keep = clip(&ins, |k| {
                let mut v = self.value.clone();
                v.insert_str(
                    byte_at(&self.value, at),
                    &ins[..k].iter().collect::<String>(),
                );
                self.used(&v) <= m
            });
            ins.truncate(keep);
            if ins.is_empty() {
                return Some((self.on_change)(self.value.clone()));
            }
        }
        let ins: String = ins.into_iter().collect();
        let mut v = self.value.clone();
        v.insert_str(byte_at(&self.value, at), &ins);
        let to = at + ins.chars().count();
        // A never-set cursor keeps meaning "end", so only record it when it left the end.
        if self.cursor.get().is_some() || at != n {
            self.cursor.set(to);
        }
        Some((self.on_change)(v))
    }

    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        if !ev.is_click() {
            return None;
        }
        let (lx, _) = ev.local()?;
        let chars: Vec<char> = self.value.chars().collect();
        let n = chars.len();
        let at = self.cursor.get().map_or(n, |c| c.min(n));
        let b = bounds(&chars);
        let at = snap(&b, at);
        let start = scroll_start(&chars, &b, at, usize::from(ev.area.width));
        let mut col = 0usize;
        let mut to = n;
        for w in b.windows(2).filter(|w| w[0] >= start) {
            let end = col + width(&chars[w[0]..w[1]]).max(1);
            if usize::from(lx) < end {
                to = w[0];
                break;
            }
            col = end;
        }
        self.cursor.set(to);
        Some((self.on_change)(self.value.clone()))
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        if pressed(key) && key.code == KeyCode::Enter {
            return self.on_submit.clone();
        }
        let n = self.value.chars().count();
        let at = self.cursor.get().map_or(n, |c| c.min(n));
        // A cursor handle that was never set keeps meaning "end", so only record moves.
        let (v, to) = edit(&self.value, at, key)?;
        if self.max_bytes.is_some_and(|m| {
            let n = self.used(&v);
            n > m && n > self.used(&self.value)
        }) {
            return Some((self.on_change)(self.value.clone()));
        }
        if self.cursor.get().is_some() || to != n {
            self.cursor.set(to);
        }
        Some((self.on_change)(v))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ratatui::crossterm::event::KeyModifiers;

    fn k(code: KeyCode) -> KeyEvent {
        KeyEvent::new(code, KeyModifiers::NONE)
    }

    #[test]
    fn edit_is_char_safe() {
        assert_eq!(
            edit("héy", 2, &k(KeyCode::Backspace)),
            Some(("hy".into(), 1))
        );
        assert_eq!(
            edit("日本", 1, &k(KeyCode::Char('x'))),
            Some(("日x本".into(), 2))
        );
        assert_eq!(edit("a🙂", 1, &k(KeyCode::Delete)), Some(("a".into(), 1)));
        assert_eq!(
            edit("ab", 0, &k(KeyCode::Backspace)),
            Some(("ab".into(), 0))
        );
        assert_eq!(edit("ab", 2, &k(KeyCode::Right)), Some(("ab".into(), 2)));
        assert_eq!(edit("ab", 1, &k(KeyCode::Tab)), None);
        let ctrl = KeyEvent::new(KeyCode::Char('a'), KeyModifiers::CONTROL);
        assert_eq!(edit("ab", 1, &ctrl), None);
    }

    #[test]
    fn edit_moves_by_grapheme() {
        // "e" + combining accent is one step, and so is a ZWJ family.
        assert_eq!(
            edit("ae\u{301}", 3, &k(KeyCode::Backspace)),
            Some(("a".into(), 1))
        );
        assert_eq!(
            edit("ae\u{301}", 1, &k(KeyCode::Right)),
            Some(("ae\u{301}".into(), 3))
        );
        assert_eq!(edit("👨‍👩‍👧x", 0, &k(KeyCode::Delete)), Some(("x".into(), 0)));
    }

    #[test]
    fn custom_measure_clips_paste_and_rejects_typing() {
        let json = |s: &str| s.len() + s.matches('"').count();
        let n: Node<String> = input("", "", |s| s).max_bytes(4).max_by(json).id("i");
        assert_eq!(n.on_paste("\"\"\"x"), Some("\"\"".into()));
        let n: Node<String> = input("\"\"", "", |s| s).max_bytes(4).max_by(json).id("i");
        assert_eq!(n.on_key(&k(KeyCode::Char('a'))), Some("\"\"".into()));
    }
}
