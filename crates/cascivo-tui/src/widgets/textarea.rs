use std::cell::Cell;
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::support::{plain, pressed};
use crate::class::Role;
use crate::events::Mouse;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width};

#[derive(Debug, Default)]
struct CursorState {
    pos: Cell<Option<usize>>,
    // Column Up/Down aim for, so a short line does not drag the cursor left for good.
    want: Cell<Option<usize>>,
    top: Cell<usize>,
    left: Cell<usize>,
}

/// The cursor and scroll position of a [`textarea`], kept by the app across frames.
///
/// Widgets are rebuilt on every `view`, so store one `TextCursor` and pass it to every
/// build with [`TextArea::cursor`]. The position counts `char`s from the start of the whole
/// text (newlines included); a fresh one sits at the end. Cloned handles share state.
///
/// ```
/// use cascivo_tui::widgets::TextCursor;
///
/// let c = TextCursor::default();
/// assert_eq!(c.get(), None); // at the end
/// c.set(3);
/// assert_eq!(c.get(), Some(3));
/// ```
#[derive(Debug, Clone, Default)]
pub struct TextCursor(Rc<CursorState>);

impl TextCursor {
    /// The cursor position in chars, or `None` for the end of the text.
    pub fn get(&self) -> Option<usize> {
        self.0.pos.get()
    }

    /// Puts the cursor before the `pos`-th char (clamped to the text when drawn or edited).
    pub fn set(&self, pos: usize) {
        self.0.pos.set(Some(pos));
        self.0.want.set(None);
    }

    /// The first visible line as of the last render.
    pub fn top(&self) -> usize {
        self.0.top.get()
    }
}

/// A multi-line text field under construction; converts into a [`Node`] with `.into()` or
/// [`TextArea::id`].
pub struct TextArea<M> {
    value: String,
    placeholder: String,
    on_change: Rc<dyn Fn(String) -> M>,
    on_submit: Option<M>,
    cursor: TextCursor,
    max_bytes: Option<usize>,
    class: String,
}

/// A multi-line text field showing `value` (or the muted `placeholder` when empty). Give it a
/// height with `h-N` (it needs rows to show); it scrolls to keep the cursor visible, in both
/// directions (lines do not wrap).
///
/// Keys: typing and Enter (a newline) insert at the cursor; Backspace/Delete remove;
/// Left/Right/Up/Down move (Up/Down remember the column), Home/End go to the line's ends,
/// Ctrl-Home/Ctrl-End to the text's. Every one emits `on_change(new_value)`; a pure cursor
/// move emits the unchanged value, so the app just stores what it receives. Editing is by
/// `char`. [`on_submit`](TextArea::on_submit) fires on Ctrl-Enter or Alt-Enter. Tab and
/// anything else pass through.
///
/// A focused textarea is the text owner: printable keys and pastes reach it first. A paste
/// inserts in one `on_change` (`\r\n` becomes `\n`, tabs become four spaces, other control
/// characters are dropped). A left click moves the cursor; the wheel moves it three lines.
/// While focused it asks for the terminal's hardware cursor.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::textarea;
///
/// let n: Node<String> = textarea("ab\ncd", "notes", |s| s).class("h-2").id("n");
/// assert_eq!(render_to_string(&n, 6, 2).unwrap(), "ab\ncd");
/// ```
pub fn textarea<M>(
    value: &str,
    placeholder: &str,
    on_change: impl Fn(String) -> M + 'static,
) -> TextArea<M> {
    TextArea {
        value: value.to_owned(),
        placeholder: placeholder.to_owned(),
        on_change: Rc::new(on_change),
        on_submit: None,
        cursor: TextCursor::default(),
        max_bytes: None,
        class: String::new(),
    }
}

impl<M> TextArea<M> {
    /// Emits a clone of `msg` on Ctrl-Enter or Alt-Enter.
    #[must_use]
    pub fn on_submit(mut self, msg: M) -> Self {
        self.on_submit = Some(msg);
        self
    }

    /// Keeps the cursor and scroll position in `cursor` (see [`TextCursor`]).
    #[must_use]
    pub fn cursor(mut self, cursor: &TextCursor) -> Self {
        self.cursor = cursor.clone();
        self
    }

    /// Limits the text to `n` UTF-8 bytes. An edit that would exceed it is rejected (the
    /// unchanged value is emitted); a paste is clipped to the room left, on a char boundary.
    /// Deleting always works, even when the app set a longer value. Show the usage with
    /// [`byte_counter`].
    #[must_use]
    pub fn max_bytes(mut self, n: usize) -> Self {
        self.max_bytes = Some(n);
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

impl<M: Clone + 'static> From<TextArea<M>> for Node<M> {
    fn from(t: TextArea<M>) -> Self {
        let class = format!("bg-surface2 focus:bg-surface {}", t.class);
        Node::leaf(
            class.trim(),
            TextAreaW {
                chars: t.value.chars().collect(),
                placeholder: t.placeholder,
                on_change: t.on_change,
                on_submit: t.on_submit,
                cursor: t.cursor,
                max_bytes: t.max_bytes,
            },
        )
    }
}

struct TextAreaW<M> {
    chars: Vec<char>,
    placeholder: String,
    on_change: Rc<dyn Fn(String) -> M>,
    on_submit: Option<M>,
    cursor: TextCursor,
    max_bytes: Option<usize>,
}

fn byte_len(chars: &[char]) -> usize {
    chars.iter().map(|c| c.len_utf8()).sum()
}

/// A live `used/max` counter for a length-limited field (`used` alone without a limit), in
/// bytes. It turns `text-danger` once the limit is reached. Put it beside or under the field.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::byte_counter;
///
/// let n: Node = byte_counter("héllo", Some(10));
/// assert_eq!(render_to_string(&n, 8, 1).unwrap(), "6/10");
/// ```
pub fn byte_counter<M>(value: &str, max: Option<usize>) -> Node<M> {
    let label = max.map_or_else(
        || value.len().to_string(),
        |m| format!("{}/{m}", value.len()),
    );
    let class = if max.is_some_and(|m| value.len() >= m) {
        "text-danger"
    } else {
        "text-muted"
    };
    crate::node::text(label).class(class).into()
}

/// `(start, end)` char ranges of each line, newline excluded. Always at least one line; a
/// trailing newline yields a final empty one.
fn lines(chars: &[char]) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    let mut start = 0;
    for (i, c) in chars.iter().enumerate() {
        if *c == '\n' {
            out.push((start, i));
            start = i + 1;
        }
    }
    out.push((start, chars.len()));
    out
}

/// The line index and column of char position `pos`.
fn locate(ls: &[(usize, usize)], pos: usize) -> (usize, usize) {
    let line = ls.iter().rposition(|(s, _)| *s <= pos).unwrap_or(0);
    (line, pos - ls[line].0)
}

fn cw(c: char) -> usize {
    let mut b = [0u8; 4];
    str_width(c.encode_utf8(&mut b)).max(1)
}

/// Result of an edit: the new chars, the cursor and the column Up/Down should keep aiming for.
struct Edit {
    chars: Vec<char>,
    pos: usize,
    want: Option<usize>,
}

/// Applies an editing/moving key with the cursor at `pos`. `None` when the key is not ours.
fn edit(chars: &[char], pos: usize, want: Option<usize>, key: &KeyEvent) -> Option<Edit> {
    if !pressed(key) {
        return None;
    }
    let ls = lines(chars);
    let (line, col) = locate(&ls, pos);
    let ctrl = key.modifiers.contains(KeyModifiers::CONTROL);
    let mut v = chars.to_vec();
    let mut keep = None;
    let to = match key.code {
        KeyCode::Char(c) if plain(key) && !c.is_control() => {
            v.insert(pos, c);
            pos + 1
        }
        KeyCode::Enter if plain(key) => {
            v.insert(pos, '\n');
            pos + 1
        }
        KeyCode::Backspace if pos > 0 => {
            v.remove(pos - 1);
            pos - 1
        }
        KeyCode::Delete if pos < chars.len() => {
            v.remove(pos);
            pos
        }
        KeyCode::Backspace | KeyCode::Delete => pos,
        KeyCode::Left => pos.saturating_sub(1),
        KeyCode::Right => (pos + 1).min(chars.len()),
        KeyCode::Up | KeyCode::Down => {
            let goal = want.unwrap_or(col);
            keep = Some(goal);
            let target = if key.code == KeyCode::Up {
                line.checked_sub(1)
            } else {
                (line + 1 < ls.len()).then_some(line + 1)
            };
            match target {
                Some(t) => ls[t].0 + goal.min(ls[t].1 - ls[t].0),
                None if key.code == KeyCode::Up => 0,
                None => chars.len(),
            }
        }
        KeyCode::Home if ctrl => 0,
        KeyCode::End if ctrl => chars.len(),
        KeyCode::Home => ls[line].0,
        KeyCode::End => ls[line].1,
        _ => return None,
    };
    Some(Edit {
        chars: v,
        pos: to,
        want: keep,
    })
}

impl<M> TextAreaW<M> {
    fn pos(&self) -> usize {
        self.cursor
            .0
            .pos
            .get()
            .map_or(self.chars.len(), |p| p.min(self.chars.len()))
    }

    /// Whether `e` grows the text past the limit (shrinking an over-long value is fine).
    fn over(&self, e: &Edit) -> bool {
        self.max_bytes
            .is_some_and(|m| byte_len(&e.chars) > m && byte_len(&e.chars) > byte_len(&self.chars))
    }

    fn commit(&self, e: Edit) -> M {
        let end = e.pos == e.chars.len();
        // A never-set cursor keeps meaning "end", so only record it once it left the end.
        if self.cursor.0.pos.get().is_some() || !end {
            self.cursor.0.pos.set(Some(e.pos));
        }
        self.cursor.0.want.set(e.want);
        (self.on_change)(e.chars.into_iter().collect())
    }
}

impl<M: Clone> Widget<M> for TextAreaW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let room = usize::from(area.width);
        let rows = usize::from(area.height);
        if self.chars.is_empty() {
            let muted = base.fg(cx.theme.color(Role::Muted));
            buf.set_stringn(area.x, area.y, &self.placeholder, room, muted);
        }
        let ls = lines(&self.chars);
        let (line, col) = locate(&ls, self.pos());
        let st = &self.cursor.0;
        let mut top = st.top.get().min(ls.len().saturating_sub(1));
        if line < top {
            top = line;
        } else if line >= top + rows {
            top = line + 1 - rows;
        }
        st.top.set(top);
        let mut left = st.left.get().min(col);
        let cur = &self.chars[ls[line].0..ls[line].0 + col];
        while left < col && cur[left..].iter().map(|c| cw(*c)).sum::<usize>() + 1 > room {
            left += 1;
        }
        st.left.set(left);
        for (r, (s, e)) in ls.iter().enumerate().skip(top).take(rows) {
            let y = area.y + u16::try_from(r - top).unwrap_or(0);
            let mut x = 0usize;
            for c in self.chars[*s..*e].iter().skip(left) {
                let w = cw(*c);
                if x + w > room {
                    break;
                }
                let mut b = [0u8; 4];
                buf.set_string(
                    area.x + u16::try_from(x).unwrap_or(0),
                    y,
                    c.encode_utf8(&mut b),
                    base,
                );
                x += w;
            }
        }
        if cx.state.focused {
            let x: usize = cur[left..].iter().map(|c| cw(*c)).sum();
            let under = self.chars.get(self.pos()).filter(|c| **c != '\n');
            let w = under.map_or(1, |c| cw(*c));
            if let (Ok(dx), Ok(dy)) = (u16::try_from(x), u16::try_from(line - top))
                && dx < area.width
            {
                let w = u16::try_from(w).unwrap_or(1).min(area.width - dx);
                cx.set_cursor(area.x + dx, area.y + dy);
                buf.set_style(
                    Rect::new(area.x + dx, area.y + dy, w, 1),
                    base.add_modifier(Modifier::REVERSED),
                );
            }
        }
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        let ls = lines(&self.chars);
        let n = match axis {
            Direction::Vertical => ls.len().max(1),
            Direction::Horizontal => {
                ls.iter()
                    .map(|(s, e)| self.chars[*s..*e].iter().map(|c| cw(*c)).sum::<usize>())
                    .max()
                    .unwrap_or(0)
                    .max(str_width(&self.placeholder))
                    + 1
            }
        };
        u16::try_from(n).unwrap_or(u16::MAX)
    }

    fn focusable(&self) -> bool {
        true
    }

    fn owns_text(&self) -> bool {
        true
    }

    fn on_paste(&self, text: &str) -> Option<M> {
        let ins: Vec<char> = text
            .replace("\r\n", "\n")
            .replace('\r', "\n")
            .replace('\t', "    ")
            .chars()
            .filter(|c| *c == '\n' || !c.is_control())
            .collect();
        if ins.is_empty() {
            return None;
        }
        let mut ins = ins;
        if let Some(m) = self.max_bytes {
            let mut room = m.saturating_sub(byte_len(&self.chars));
            let keep = ins
                .iter()
                .take_while(|c| {
                    let n = c.len_utf8();
                    let fits = n <= room;
                    if fits {
                        room -= n;
                    }
                    fits
                })
                .count();
            ins.truncate(keep);
            if ins.is_empty() {
                return Some(self.commit(Edit {
                    chars: self.chars.clone(),
                    pos: self.pos(),
                    want: None,
                }));
            }
        }
        let at = self.pos();
        let mut v = self.chars.clone();
        let to = at + ins.len();
        v.splice(at..at, ins);
        Some(self.commit(Edit {
            chars: v,
            pos: to,
            want: None,
        }))
    }

    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        let ls = lines(&self.chars);
        if let Some(w) = ev.wheel() {
            let k = KeyEvent::new(
                if w > 0 { KeyCode::Down } else { KeyCode::Up },
                KeyModifiers::NONE,
            );
            let mut e = Edit {
                chars: self.chars.clone(),
                pos: self.pos(),
                want: self.cursor.0.want.get(),
            };
            for _ in 0..3 {
                e = edit(&e.chars, e.pos, e.want, &k)?;
            }
            return Some(self.commit(e));
        }
        if !ev.is_click() {
            return None;
        }
        let (lx, ly) = ev.local()?;
        let line = (self.cursor.0.top.get() + usize::from(ly)).min(ls.len() - 1);
        let (s, e) = ls[line];
        let (mut x, mut to) = (0usize, e);
        for (i, c) in self.chars[s..e]
            .iter()
            .enumerate()
            .skip(self.cursor.0.left.get())
        {
            let end = x + cw(*c);
            if usize::from(lx) < end {
                to = s + i;
                break;
            }
            x = end;
        }
        Some(self.commit(Edit {
            chars: self.chars.clone(),
            pos: to,
            want: None,
        }))
    }

    fn on_key(&self, key: &KeyEvent) -> Option<M> {
        if pressed(key)
            && key.code == KeyCode::Enter
            && key
                .modifiers
                .intersects(KeyModifiers::CONTROL | KeyModifiers::ALT)
        {
            return self.on_submit.clone();
        }
        let e = edit(&self.chars, self.pos(), self.cursor.0.want.get(), key)?;
        if self.over(&e) {
            return Some(self.commit(Edit {
                chars: self.chars.clone(),
                pos: self.pos(),
                want: self.cursor.0.want.get(),
            }));
        }
        Some(self.commit(e))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::render_to_string;

    fn k(code: KeyCode) -> KeyEvent {
        KeyEvent::new(code, KeyModifiers::NONE)
    }

    fn cs(s: &str) -> Vec<char> {
        s.chars().collect()
    }

    fn run(s: &str, pos: usize, code: KeyCode) -> (String, usize) {
        let e = edit(&cs(s), pos, None, &k(code)).unwrap();
        (e.chars.into_iter().collect(), e.pos)
    }

    #[test]
    fn edit_inserts_newline_and_deletes_across_lines() {
        assert_eq!(run("ab", 1, KeyCode::Enter), ("a\nb".into(), 2));
        assert_eq!(run("a\nb", 2, KeyCode::Backspace), ("ab".into(), 1));
        assert_eq!(run("a\nb", 1, KeyCode::Delete), ("ab".into(), 1));
        assert_eq!(run("日本", 1, KeyCode::Char('x')), ("日x本".into(), 2));
    }

    #[test]
    fn home_end_and_vertical_moves_with_sticky_column() {
        assert_eq!(run("ab\ncd", 4, KeyCode::Home).1, 3);
        assert_eq!(run("ab\ncd", 3, KeyCode::End).1, 5);
        // Down from col 3 of a long line lands at the end of a short one, then back at 3.
        let t = cs("abcd\nx\nefgh");
        let a = edit(&t, 3, None, &k(KeyCode::Down)).unwrap();
        assert_eq!(a.pos, 6);
        let b = edit(&t, a.pos, a.want, &k(KeyCode::Down)).unwrap();
        assert_eq!(b.pos, 10);
        assert_eq!(run("ab", 1, KeyCode::Up).1, 0);
        assert_eq!(run("ab", 1, KeyCode::Down).1, 2);
        let ctrl = KeyEvent::new(KeyCode::End, KeyModifiers::CONTROL);
        assert_eq!(edit(&cs("a\nb"), 0, None, &ctrl).unwrap().pos, 3);
    }

    #[test]
    fn ctrl_chars_and_other_keys_pass() {
        assert!(edit(&cs("a"), 0, None, &k(KeyCode::Tab)).is_none());
        let c = KeyEvent::new(KeyCode::Char('a'), KeyModifiers::CONTROL);
        assert!(edit(&cs("a"), 0, None, &c).is_none());
    }

    #[test]
    fn renders_lines_scroll_and_placeholder() {
        let n: Node<String> = textarea("a\nb\nc\nd", "", |s| s).class("h-2").id("t");
        // The cursor is at the end, so the last two lines show.
        assert_eq!(render_to_string(&n, 4, 2).unwrap(), "c\nd");
        let e: Node<String> = textarea("", "notes", |s| s).class("h-2").id("t");
        assert_eq!(render_to_string(&e, 8, 2).unwrap(), "notes");
    }

    #[test]
    fn widget_keys_paste_submit() {
        let c = TextCursor::default();
        let n: Node<String> = textarea("ab", "", |s| s)
            .cursor(&c)
            .on_submit("SUB".into())
            .id("t");
        assert_eq!(n.on_key(&k(KeyCode::Char('c'))), Some("abc".into()));
        let ctrl = KeyEvent::new(KeyCode::Enter, KeyModifiers::CONTROL);
        assert_eq!(n.on_key(&ctrl), Some("SUB".into()));
        assert_eq!(n.on_key(&k(KeyCode::Enter)), Some("ab\n".into()));
        assert_eq!(n.on_key(&k(KeyCode::Left)), Some("ab".into()));
        assert_eq!(c.get(), Some(1));
        assert_eq!(n.on_paste("x\r\ny\t\u{7}"), Some("ax\ny    b".into()));
        assert_eq!(c.get(), Some(8));
        assert!(n.is_text_owner());
    }
}
