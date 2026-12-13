use std::cell::{Cell, RefCell};
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::graphemes::{bounds, clip, next, prev, snap, width, word_next, word_prev};
use super::support::{plain, pressed};
use crate::class::Role;
use crate::events::Mouse;
use crate::layout::RenderCx;
use crate::node::{Node, Widget, str_width};

/// Undo steps kept per [`Cursor`].
const HISTORY: usize = 200;

/// What the last edit was, so a run of typing (or of Backspace) is one undo step.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
enum Kind {
    #[default]
    Move,
    Type,
    Back,
    Fwd,
    Other,
}

type Snapshot = (Vec<char>, usize);

#[derive(Debug, Default)]
struct CursorState {
    pos: Cell<Option<usize>>,
    // The fixed end of a selection; the caret is the other end.
    anchor: Cell<Option<usize>>,
    undo: RefCell<Vec<Snapshot>>,
    redo: RefCell<Vec<Snapshot>>,
    last: Cell<Kind>,
    clipboard: RefCell<Option<String>>,
}

/// A text cursor the app can keep across frames, counted in `char`s.
///
/// Widgets are rebuilt on every `view`, so the cursor lives in the app: store one `Cursor`
/// and pass it to every build with [`Input::cursor`]. A fresh `Cursor` sits at the end of
/// the text. The widget moves it itself on Left/Right/Home/End and after edits; cloned
/// handles share one position, the selection, the undo/redo history and the internal
/// clipboard (so an input whose text the app replaces wholesale should get a fresh `Cursor`
/// or call [`clear_history`](Cursor::clear_history)).
///
/// ```
/// use cascivo_tui::widgets::Cursor;
///
/// let c = Cursor::default();
/// assert_eq!(c.get(), None); // at the end
/// c.set(2);
/// assert_eq!(c.get(), Some(2));
/// c.select(0, 2);
/// assert_eq!(c.selection(), Some((0, 2)));
/// ```
#[derive(Debug, Clone, Default)]
pub struct Cursor(Rc<CursorState>);

impl Cursor {
    /// The cursor position in chars, or `None` for the end of the text.
    pub fn get(&self) -> Option<usize> {
        self.0.pos.get()
    }

    /// Puts the cursor before the `pos`-th char (clamped to the text when drawn or edited)
    /// and drops any selection.
    pub fn set(&self, pos: usize) {
        self.0.pos.set(Some(pos));
        self.0.anchor.set(None);
    }

    /// The selected char range as `(start, end)`, ordered, or `None` when nothing is selected.
    pub fn selection(&self) -> Option<(usize, usize)> {
        let (a, p) = (self.0.anchor.get()?, self.0.pos.get()?);
        (a != p).then(|| (a.min(p), a.max(p)))
    }

    /// Selects from `anchor` to `caret` (chars; the caret is where the cursor sits).
    pub fn select(&self, anchor: usize, caret: usize) {
        self.0.pos.set(Some(caret));
        self.0.anchor.set(Some(anchor));
    }

    /// The text last copied or cut with Ctrl+C / Ctrl+X, so the app can forward it to the
    /// system clipboard (see [`write_clipboard_copy`](super::write_clipboard_copy)).
    pub fn clipboard(&self) -> Option<String> {
        self.0.clipboard.borrow().clone()
    }

    /// Forgets the undo and redo history.
    pub fn clear_history(&self) {
        self.0.undo.borrow_mut().clear();
        self.0.redo.borrow_mut().clear();
        self.0.last.set(Kind::Move);
    }
}

/// A single-line text field under construction; converts into a [`Node`] with `.into()` or
/// [`Input::id`].
pub struct Input<M> {
    value: String,
    placeholder: String,
    on_change: Rc<dyn Fn(String) -> M>,
    on_submit: Option<M>,
    on_copy: Option<Rc<dyn Fn(String) -> M>>,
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
/// grapheme cluster and never splits a UTF-8 sequence. Ctrl/Alt+Left/Right move by word;
/// Ctrl+W and Ctrl/Alt+Backspace delete the word before, Ctrl/Alt+Delete the word after,
/// Ctrl+U everything before the cursor, Ctrl+K everything after. Ctrl+Z undoes, Ctrl+Y or
/// Ctrl+Shift+Z redoes; a run of typing (or of Backspace) is one step. Shift+Left/Right/
/// Home/End (also with word moves) select, Ctrl+A selects all; typing, paste and
/// Backspace/Delete replace or remove the selection, drawn reversed. Ctrl+C copies, Ctrl+X
/// cuts and Ctrl+V pastes an internal clipboard ([`Cursor::clipboard`], [`Input::on_copy`]);
/// Ctrl+C/Ctrl+X without a selection and other Ctrl/Alt keys pass through. A bracketed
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
        on_copy: None,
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

    /// Emits `f(text)` on Ctrl+C with a selection, so the app can forward the text to the
    /// system clipboard. Without it Ctrl+C emits `on_change` with the unchanged value. The
    /// text is also kept in [`Cursor::clipboard`] for Ctrl+V.
    #[must_use]
    pub fn on_copy(mut self, f: impl Fn(String) -> M + 'static) -> Self {
        self.on_copy = Some(Rc::new(f));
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
                on_copy: i.on_copy,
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
    on_copy: Option<Rc<dyn Fn(String) -> M>>,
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

/// Applies an editing/moving key to `chars` with the cursor at `at`. Returns the new text,
/// cursor and edit kind, or `None` when the key is not ours. Moves and deletes go by
/// grapheme cluster. Selection, clipboard and undo keys are handled by the widget.
fn core(chars: &[char], at: usize, key: &KeyEvent) -> Option<(Vec<char>, usize, Kind)> {
    if !pressed(key) {
        return None;
    }
    let b = bounds(chars);
    let at = snap(&b, at.min(chars.len()));
    let n = chars.len();
    let word = key
        .modifiers
        .intersects(KeyModifiers::CONTROL | KeyModifiers::ALT);
    let mut v = chars.to_vec();
    let mut kind = Kind::Move;
    let to = match key.code {
        KeyCode::Char(c) if plain(key) => {
            v.insert(at, c);
            kind = Kind::Type;
            at + 1
        }
        KeyCode::Char('w') if key.modifiers == KeyModifiers::CONTROL => {
            let from = word_prev(chars, &b, at);
            v.drain(from..at);
            kind = Kind::Other;
            from
        }
        KeyCode::Char('u') if key.modifiers == KeyModifiers::CONTROL => {
            v.drain(..at);
            kind = Kind::Other;
            0
        }
        KeyCode::Char('k') if key.modifiers == KeyModifiers::CONTROL => {
            v.truncate(at);
            kind = Kind::Other;
            at
        }
        KeyCode::Backspace if word => {
            let from = word_prev(chars, &b, at);
            v.drain(from..at);
            kind = Kind::Other;
            from
        }
        KeyCode::Delete if word => {
            v.drain(at..word_next(chars, &b, at));
            kind = Kind::Other;
            at
        }
        KeyCode::Backspace => {
            let from = prev(&b, at);
            v.drain(from..at);
            kind = Kind::Back;
            from
        }
        KeyCode::Delete => {
            v.drain(at..next(&b, at));
            kind = Kind::Fwd;
            at
        }
        KeyCode::Left if word => word_prev(chars, &b, at),
        KeyCode::Right if word => word_next(chars, &b, at),
        KeyCode::Left => prev(&b, at),
        KeyCode::Right => next(&b, at),
        KeyCode::Home => 0,
        KeyCode::End => n,
        _ => return None,
    };
    Some((v, to, kind))
}

/// String form of [`core`] for plain keys (no selection or history).
#[cfg(test)]
fn edit(value: &str, at: usize, key: &KeyEvent) -> Option<(String, usize)> {
    let chars: Vec<char> = value.chars().collect();
    let (v, to, _) = core(&chars, at, key)?;
    Some((v.into_iter().collect(), to))
}

impl<M> InputW<M> {
    fn used(&self, s: &str) -> usize {
        self.measure.as_ref().map_or(s.len(), |f| f(s))
    }

    fn chars(&self) -> Vec<char> {
        self.value.chars().collect()
    }

    fn at(&self, chars: &[char]) -> usize {
        let p = self
            .cursor
            .0
            .pos
            .get()
            .map_or(chars.len(), |p| p.min(chars.len()));
        snap(&bounds(chars), p)
    }

    /// The ordered selection clamped to the text, if any.
    fn sel(&self, chars: &[char]) -> Option<(usize, usize)> {
        let a = self.cursor.0.anchor.get()?.min(chars.len());
        let p = self.at(chars);
        (a != p).then(|| (a.min(p), a.max(p)))
    }

    fn unchanged(&self) -> M {
        (self.on_change)(self.value.clone())
    }

    fn set_pos(&self, pos: usize, len: usize, anchor: Option<usize>) {
        let st = &self.cursor.0;
        // A never-set cursor keeps meaning "end", so only record it once it left the end.
        if st.pos.get().is_some() || pos != len || anchor.is_some() {
            st.pos.set(Some(pos));
        }
        st.anchor.set(anchor);
    }

    /// Records `new` as the value, pushing an undo step unless it continues a run of the
    /// same kind of edit.
    fn commit(&self, new: Vec<char>, pos: usize, anchor: Option<usize>, kind: Kind) -> M {
        let st = &self.cursor.0;
        let old = self.chars();
        if new == old {
            st.last.set(Kind::Move);
        } else {
            if kind == Kind::Other || kind != st.last.get() {
                let mut u = st.undo.borrow_mut();
                u.push((old.clone(), self.at(&old)));
                if u.len() > HISTORY {
                    u.remove(0);
                }
            }
            st.redo.borrow_mut().clear();
            st.last.set(kind);
        }
        self.set_pos(pos, new.len(), anchor);
        (self.on_change)(new.into_iter().collect())
    }

    /// Whether `new` grows the text past the limit (shrinking an over-long value is fine).
    fn over(&self, new: &[char]) -> bool {
        self.max_bytes.is_some_and(|m| {
            let n = self.used(&new.iter().collect::<String>());
            n > m && n > self.used(&self.value)
        })
    }

    /// Ctrl-Z (`redo` false) or Ctrl-Y: swaps in the newest snapshot of one stack and parks
    /// the current text on the other. With nothing to restore the text is unchanged.
    fn travel(&self, redo: bool) -> M {
        let st = &self.cursor.0;
        let (from, to) = if redo {
            (&st.redo, &st.undo)
        } else {
            (&st.undo, &st.redo)
        };
        let snap = from.borrow_mut().pop();
        st.last.set(Kind::Move);
        match snap {
            Some((chars, pos)) => {
                let old = self.chars();
                to.borrow_mut().push((old.clone(), self.at(&old)));
                self.set_pos(pos.min(chars.len()), chars.len(), None);
                (self.on_change)(chars.into_iter().collect())
            }
            None => self.unchanged(),
        }
    }

    /// Inserts `text` (control chars dropped) over the selection, clipped to the byte limit.
    fn insert(&self, text: &str) -> Option<M> {
        let mut ins: Vec<char> = text.chars().filter(|c| !c.is_control()).collect();
        if ins.is_empty() {
            return None;
        }
        let chars = self.chars();
        let (s, e) = self.sel(&chars).unwrap_or_else(|| {
            let at = self.at(&chars);
            (at, at)
        });
        let join = |ins: &[char]| -> Vec<char> {
            let mut v = chars[..s].to_vec();
            v.extend_from_slice(ins);
            v.extend_from_slice(&chars[e..]);
            v
        };
        if self.max_bytes.is_some_and(|m| {
            // Only the growth is limited: replacing a selection with less is always fine.
            self.used(&join(&ins).iter().collect::<String>()) > m
        }) {
            let m = self.max_bytes.unwrap_or(usize::MAX);
            let keep = clip(&ins, |k| {
                self.used(&join(&ins[..k]).iter().collect::<String>()) <= m
            });
            ins.truncate(keep);
            if ins.is_empty() {
                return Some(self.unchanged());
            }
        }
        let to = s + ins.len();
        Some(self.commit(join(&ins), to, None, Kind::Other))
    }

    fn copy(&self, chars: &[char], (s, e): (usize, usize)) -> String {
        let text: String = chars[s..e].iter().collect();
        *self.cursor.0.clipboard.borrow_mut() = Some(text.clone());
        text
    }
}

impl<M: Clone> Widget<M> for InputW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let chars: Vec<char> = self.value.chars().collect();
        let b = bounds(&chars);
        let at = self.at(&chars);
        let room = usize::from(area.width);
        let start = scroll_start(&chars, &b, at, room);
        if chars.is_empty() {
            let muted = base.fg(cx.theme.color(Role::Muted));
            buf.set_stringn(area.x, area.y, &self.placeholder, room, muted);
        } else {
            let shown: String = chars[start..].iter().collect();
            buf.set_stringn(area.x, area.y, &shown, room, base);
        }
        if let Some((s, e)) = self.sel(&chars) {
            let (s, e) = (s.max(start), e.max(start));
            if let (Ok(dx), Ok(w)) = (
                u16::try_from(width(&chars[start..s])),
                u16::try_from(width(&chars[s..e])),
            ) && dx < area.width
            {
                buf.set_style(
                    Rect::new(area.x + dx, area.y, w.min(area.width - dx), 1),
                    base.add_modifier(Modifier::REVERSED),
                );
            }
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
        self.insert(text)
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
        if !pressed(key) {
            return None;
        }
        if key.code == KeyCode::Enter {
            return self.on_submit.clone();
        }
        let chars = self.chars();
        let at = self.at(&chars);
        let sel = self.sel(&chars);
        let shift = key.modifiers.contains(KeyModifiers::SHIFT);
        if key.modifiers.contains(KeyModifiers::CONTROL)
            && !key.modifiers.contains(KeyModifiers::ALT)
            && let KeyCode::Char(c) = key.code
        {
            match c {
                'z' if !shift => return Some(self.travel(false)),
                'Z' | 'z' | 'y' | 'Y' => return Some(self.travel(true)),
                'a' => {
                    self.cursor.select(0, chars.len());
                    return Some(self.unchanged());
                }
                'c' => {
                    let text = self.copy(&chars, sel?);
                    return Some(match &self.on_copy {
                        Some(f) => f(text),
                        None => self.unchanged(),
                    });
                }
                'x' => {
                    let (s, e) = sel?;
                    self.copy(&chars, (s, e));
                    let mut v = chars.clone();
                    v.drain(s..e);
                    return Some(self.commit(v, s, None, Kind::Other));
                }
                'v' => {
                    let text = self.cursor.clipboard()?;
                    return self.insert(&text);
                }
                _ => {}
            }
        }
        let replaces = match key.code {
            KeyCode::Char(c) => {
                (plain(key) && !c.is_control())
                    || key.modifiers == KeyModifiers::CONTROL && c == 'w'
            }
            KeyCode::Backspace | KeyCode::Delete => true,
            _ => false,
        };
        let moves = matches!(
            key.code,
            KeyCode::Left | KeyCode::Right | KeyCode::Home | KeyCode::End
        );
        let (v, to, kind) = match sel {
            Some((s, e)) if replaces => {
                let mut v = chars.clone();
                let typed = match key.code {
                    KeyCode::Char(c) if plain(key) => Some(c),
                    _ => None,
                };
                v.splice(s..e, typed);
                (v, s + usize::from(typed.is_some()), Kind::Other)
            }
            _ => core(&chars, at, key)?,
        };
        if self.over(&v) {
            return Some(self.unchanged());
        }
        if moves {
            let anchor = shift.then(|| {
                self.cursor
                    .0
                    .anchor
                    .get()
                    .map_or(at, |a| a.min(chars.len()))
            });
            self.cursor.0.last.set(Kind::Move);
            self.set_pos(to, v.len(), anchor);
            return Some(self.unchanged());
        }
        Some(self.commit(v, to, None, kind))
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

    fn mk(code: KeyCode, m: KeyModifiers) -> KeyEvent {
        KeyEvent::new(code, m)
    }
    const C: KeyModifiers = KeyModifiers::CONTROL;
    const S: KeyModifiers = KeyModifiers::SHIFT;

    /// Feeds `keys` to an input holding `text`, threading the value like an app would.
    fn run(text: &str, cur: &Cursor, keys: &[KeyEvent]) -> String {
        let mut v = text.to_owned();
        for key in keys {
            let n: Node<String> = input(&v, "", |s| s).cursor(cur).id("i");
            if let Some(s) = n.on_key(key) {
                v = s;
            }
        }
        v
    }

    fn ch(c: char) -> KeyEvent {
        k(KeyCode::Char(c))
    }

    #[test]
    fn word_moves_and_deletes() {
        let c = Cursor::default();
        assert_eq!(run("foo bar", &c, &[mk(KeyCode::Left, C)]), "foo bar");
        assert_eq!(c.get(), Some(4));
        run("foo bar", &c, &[mk(KeyCode::Left, KeyModifiers::ALT)]);
        assert_eq!(c.get(), Some(0));
        run("foo bar", &c, &[mk(KeyCode::Right, C)]);
        assert_eq!(c.get(), Some(3));
        let c = Cursor::default();
        assert_eq!(run("foo bar", &c, &[mk(KeyCode::Char('w'), C)]), "foo ");
        let c = Cursor::default();
        assert_eq!(run("foo bar", &c, &[mk(KeyCode::Backspace, C)]), "foo ");
        let c = Cursor::default();
        c.set(0);
        assert_eq!(
            run("foo bar", &c, &[mk(KeyCode::Delete, KeyModifiers::ALT)]),
            " bar"
        );
    }

    #[test]
    fn kill_to_start_and_end() {
        let c = Cursor::default();
        c.set(3);
        assert_eq!(run("foo bar", &c, &[mk(KeyCode::Char('u'), C)]), " bar");
        assert_eq!(c.get(), Some(0));
        let c = Cursor::default();
        c.set(3);
        assert_eq!(run("foo bar", &c, &[mk(KeyCode::Char('k'), C)]), "foo");
    }

    #[test]
    fn undo_redo_coalesces_runs() {
        let c = Cursor::default();
        let v = run("", &c, &[ch('a'), ch('b'), ch('c')]);
        assert_eq!(v, "abc");
        let v = run(&v, &c, &[mk(KeyCode::Char('z'), C)]);
        assert_eq!(v, "");
        let v = run(&v, &c, &[mk(KeyCode::Char('y'), C)]);
        assert_eq!(v, "abc");
        let v = run(&v, &c, &[mk(KeyCode::Char('z'), C)]);
        let v = run(&v, &c, &[mk(KeyCode::Char('Z'), C | S)]);
        assert_eq!(v, "abc");
        // Backspace run is one step too.
        let v = run(&v, &c, &[k(KeyCode::Backspace), k(KeyCode::Backspace)]);
        assert_eq!(v, "a");
        assert_eq!(run(&v, &c, &[mk(KeyCode::Char('z'), C)]), "abc");
        c.clear_history();
        assert_eq!(run("abc", &c, &[mk(KeyCode::Char('z'), C)]), "abc");
    }

    #[test]
    fn ctrl_keys_not_listed_bubble() {
        let c = Cursor::default();
        let n: Node<String> = input("ab", "", |s| s).cursor(&c).id("i");
        assert_eq!(n.on_key(&mk(KeyCode::Char('q'), C)), None);
        assert_eq!(n.on_key(&mk(KeyCode::Char('b'), KeyModifiers::ALT)), None);
    }

    #[test]
    fn edits_respect_max_bytes() {
        let c = Cursor::default();
        let n: Node<String> = input("abcd", "", |s| s).max_bytes(4).cursor(&c).id("i");
        assert_eq!(n.on_key(&ch('x')), Some("abcd".into()));
        // Undo never grows past the limit by itself, but kill still works at the limit.
        assert_eq!(n.on_key(&mk(KeyCode::Char('u'), C)), Some("".into()));
    }

    #[test]
    fn shift_extends_selection_and_plain_move_clears() {
        let c = Cursor::default();
        c.set(1);
        run("hello", &c, &[mk(KeyCode::Right, S), mk(KeyCode::Right, S)]);
        assert_eq!(c.selection(), Some((1, 3)));
        run("hello", &c, &[mk(KeyCode::Left, S)]);
        assert_eq!(c.selection(), Some((1, 2)));
        run("hello", &c, &[mk(KeyCode::End, S)]);
        assert_eq!(c.selection(), Some((1, 5)));
        run("hello", &c, &[mk(KeyCode::Left, C | S)]);
        assert_eq!(c.selection(), Some((0, 1)));
        run("hello", &c, &[k(KeyCode::Left)]);
        assert_eq!(c.selection(), None);
    }

    #[test]
    fn select_all_and_replace_is_one_undo_step() {
        let c = Cursor::default();
        run("hello", &c, &[mk(KeyCode::Char('a'), C)]);
        assert_eq!(c.selection(), Some((0, 5)));
        let v = run("hello", &c, &[ch('x')]);
        assert_eq!(v, "x");
        assert_eq!(c.selection(), None);
        assert_eq!(run(&v, &c, &[mk(KeyCode::Char('z'), C)]), "hello");
    }

    #[test]
    fn backspace_delete_remove_selection() {
        let c = Cursor::default();
        c.select(1, 3);
        assert_eq!(run("hello", &c, &[k(KeyCode::Backspace)]), "hlo");
        assert_eq!(c.get(), Some(1));
        c.select(3, 1);
        assert_eq!(run("hello", &c, &[k(KeyCode::Delete)]), "hlo");
    }

    #[test]
    fn copy_cut_paste() {
        let c = Cursor::default();
        let n: Node<String> = input("hello", "", |s| s).cursor(&c).id("i");
        // No selection: Ctrl+C / Ctrl+X bubble.
        assert_eq!(n.on_key(&mk(KeyCode::Char('c'), C)), None);
        assert_eq!(n.on_key(&mk(KeyCode::Char('x'), C)), None);
        assert_eq!(n.on_key(&mk(KeyCode::Char('v'), C)), None);
        c.select(1, 3);
        assert_eq!(n.on_key(&mk(KeyCode::Char('c'), C)), Some("hello".into()));
        assert_eq!(c.clipboard().as_deref(), Some("el"));
        assert_eq!(n.on_key(&mk(KeyCode::Char('x'), C)), Some("hlo".into()));
        assert_eq!(c.selection(), None);
        let v = run("hlo", &c, &[mk(KeyCode::Char('v'), C)]);
        assert_eq!(v, "hello");
        assert_eq!(c.get(), Some(3));
    }

    #[test]
    fn on_copy_receives_selection() {
        let c = Cursor::default();
        let n: Node<String> = input("hello", "", |s| s)
            .on_copy(|t| format!("copied:{t}"))
            .cursor(&c)
            .id("i");
        c.select(0, 2);
        assert_eq!(
            n.on_key(&mk(KeyCode::Char('c'), C)),
            Some("copied:he".into())
        );
    }

    #[test]
    fn paste_replaces_selection_and_clips() {
        let c = Cursor::default();
        c.select(1, 4);
        let n: Node<String> = input("hello", "", |s| s).cursor(&c).id("i");
        assert_eq!(n.on_paste("XY"), Some("hXYo".into()));
        let c = Cursor::default();
        c.select(1, 4);
        let n: Node<String> = input("hello", "", |s| s).max_bytes(5).cursor(&c).id("i");
        assert_eq!(n.on_paste("123456"), Some("h123o".into()));
    }
}
