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

/// Undo steps kept per [`TextCursor`].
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
    // Column Up/Down aim for, so a short line does not drag the cursor left for good.
    want: Cell<Option<usize>>,
    top: Cell<usize>,
    left: Cell<usize>,
    undo: RefCell<Vec<Snapshot>>,
    redo: RefCell<Vec<Snapshot>>,
    last: Cell<Kind>,
    // Width of the last render, so key handlers can move by displayed row.
    width: Cell<usize>,
}

/// The cursor, scroll position and undo history of a [`textarea`], kept by the app across
/// frames.
///
/// Widgets are rebuilt on every `view`, so store one `TextCursor` and pass it to every
/// build with [`TextArea::cursor`]. The position counts `char`s from the start of the whole
/// text (newlines included); a fresh one sits at the end. Cloned handles share state,
/// including the undo and redo stacks (so a textarea whose text the app replaces wholesale
/// should get a fresh `TextCursor`).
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

    /// The first visible row (a wrapped line counts as several) as of the last render.
    pub fn top(&self) -> usize {
        self.0.top.get()
    }

    /// Forgets the undo and redo history.
    pub fn clear_history(&self) {
        self.0.undo.borrow_mut().clear();
        self.0.redo.borrow_mut().clear();
        self.0.last.set(Kind::Move);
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
    measure: Option<Measure>,
    wrap: bool,
    class: String,
}

type Measure = Rc<dyn Fn(&str) -> usize>;

/// A multi-line text field showing `value` (or the muted `placeholder` when empty). Give it a
/// height with `h-N` (it needs rows to show). Long lines soft-wrap at the width (cut between
/// grapheme clusters; [`wrap(false)`](TextArea::wrap) scrolls sideways instead) and the view
/// scrolls to keep the cursor visible.
///
/// Keys: typing and Enter (a newline) insert at the cursor; Backspace/Delete remove;
/// Left/Right/Up/Down move (Up/Down go by displayed row and remember the column), Home/End go
/// to the line's ends, Ctrl-Home/Ctrl-End to the text's. Ctrl or Alt with Left/Right move by
/// word; Ctrl-W, and Ctrl or Alt with Backspace, delete the word before the cursor; Ctrl or
/// Alt with Delete, the word after. Ctrl-Z undoes and Ctrl-Y (or Ctrl-Shift-Z) redoes; a run
/// of typing is one step (the history lives in the [`TextCursor`]). Every key emits
/// `on_change(new_value)`; a pure cursor move emits the unchanged value, so the app just
/// stores what it receives. Editing is by grapheme cluster, so an accent or a combined emoji
/// is one step. [`on_submit`](TextArea::on_submit) fires on Ctrl-Enter or Alt-Enter. Tab and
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
        measure: None,
        wrap: true,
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

    /// Keeps the cursor, scroll position and undo history in `cursor` (see [`TextCursor`]).
    #[must_use]
    pub fn cursor(mut self, cursor: &TextCursor) -> Self {
        self.cursor = cursor.clone();
        self
    }

    /// Limits the text to `n` UTF-8 bytes (or `n` units of [`max_by`](TextArea::max_by)). An
    /// edit that would exceed it is rejected (the unchanged value is emitted); a paste is
    /// clipped to the room left, on a grapheme boundary. Deleting always works, even when the
    /// app set a longer value. Show the usage with [`byte_counter`].
    #[must_use]
    pub fn max_bytes(mut self, n: usize) -> Self {
        self.max_bytes = Some(n);
        self
    }

    /// Measures the text with `f` instead of counting UTF-8 bytes, for the limit set with
    /// [`max_bytes`](TextArea::max_bytes): use it when the stored form differs (JSON escapes,
    /// where `"` costs 2). `f` gets the whole text and must not shrink as the text grows.
    #[must_use]
    pub fn max_by(mut self, f: impl Fn(&str) -> usize + 'static) -> Self {
        self.measure = Some(Rc::new(f));
        self
    }

    /// Soft-wraps long lines at the width (the default); `false` scrolls sideways instead.
    #[must_use]
    pub fn wrap(mut self, on: bool) -> Self {
        self.wrap = on;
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
                measure: t.measure,
                wrap: t.wrap,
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
    measure: Option<Measure>,
    wrap: bool,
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
    byte_counter_with(value.len(), max)
}

/// Like [`byte_counter`] for an app-chosen measure: pass `used` (what your
/// [`max_by`](TextArea::max_by) function returns for the value) and the limit.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::byte_counter_with;
///
/// let json_len = |s: &str| s.len() + s.matches('"').count();
/// let n: Node = byte_counter_with(json_len("say \"hi\""), Some(8));
/// assert_eq!(render_to_string(&n, 8, 1).unwrap(), "10/8");
/// ```
pub fn byte_counter_with<M>(used: usize, max: Option<usize>) -> Node<M> {
    let label = max.map_or_else(|| used.to_string(), |m| format!("{used}/{m}"));
    let class = if max.is_some_and(|m| used >= m) {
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

/// `(start, end)` char ranges of the displayed rows. Lines wider than `room` columns break
/// between clusters; a line filled to the last column with the cursor after it gets an empty
/// row for the cursor.
fn rows(chars: &[char], b: &[usize], room: usize, pos: usize) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    for (s, e) in lines(chars) {
        let mut rs = s;
        let mut x = 0;
        for w in b.windows(2).filter(|w| w[0] >= s && w[1] <= e) {
            let cw = width(&chars[w[0]..w[1]]).max(1);
            if x + cw > room && x > 0 {
                out.push((rs, w[0]));
                rs = w[0];
                x = 0;
            }
            x += cw;
        }
        out.push((rs, e));
        if x >= room && e > rs && pos == e && room != usize::MAX {
            out.push((e, e));
        }
    }
    out
}

/// The row index and display column of char position `pos`.
fn locate(chars: &[char], rs: &[(usize, usize)], pos: usize) -> (usize, usize) {
    let row = rs.iter().rposition(|(s, _)| *s <= pos).unwrap_or(0);
    (row, width(&chars[rs[row].0..pos]))
}

/// The cluster start in row `(s, e)` under display column `goal` (the row's end when past it).
fn pos_at(chars: &[char], b: &[usize], rs: &[(usize, usize)], row: usize, goal: usize) -> usize {
    let (s, e) = rs[row];
    let mut x = 0;
    for w in b.windows(2).filter(|w| w[0] >= s && w[1] <= e) {
        let cw = width(&chars[w[0]..w[1]]).max(1);
        if goal < x + cw {
            return w[0];
        }
        x += cw;
    }
    // The end of a wrapped row is the next row's start: stay on the last cluster.
    if rs.get(row + 1).is_some_and(|n| n.0 == e) {
        prev(b, e)
    } else {
        e
    }
}

/// Result of an edit: the new chars, the cursor and the column Up/Down should keep aiming for.
struct Edit {
    chars: Vec<char>,
    pos: usize,
    want: Option<usize>,
    kind: Kind,
}

impl Edit {
    fn same(chars: &[char], pos: usize, want: Option<usize>) -> Self {
        Self {
            chars: chars.to_vec(),
            pos,
            want,
            kind: Kind::Move,
        }
    }
}

/// Applies an editing/moving key with the cursor at `pos`; `room` is the wrap width
/// (`usize::MAX` for none). `None` when the key is not ours.
fn edit(
    chars: &[char],
    pos: usize,
    want: Option<usize>,
    key: &KeyEvent,
    room: usize,
) -> Option<Edit> {
    if !pressed(key) {
        return None;
    }
    let b = bounds(chars);
    let pos = snap(&b, pos);
    let ctrl = key.modifiers.contains(KeyModifiers::CONTROL);
    let word = key
        .modifiers
        .intersects(KeyModifiers::CONTROL | KeyModifiers::ALT);
    let mut v = chars.to_vec();
    let mut keep = None;
    let mut kind = Kind::Move;
    let to = match key.code {
        KeyCode::Char(c) if plain(key) && !c.is_control() => {
            v.insert(pos, c);
            kind = Kind::Type;
            pos + 1
        }
        KeyCode::Enter if plain(key) => {
            v.insert(pos, '\n');
            kind = Kind::Other;
            pos + 1
        }
        KeyCode::Char('w') if key.modifiers == KeyModifiers::CONTROL => {
            let from = word_prev(chars, &b, pos);
            v.drain(from..pos);
            kind = Kind::Other;
            from
        }
        KeyCode::Backspace if word => {
            let from = word_prev(chars, &b, pos);
            v.drain(from..pos);
            kind = Kind::Other;
            from
        }
        KeyCode::Delete if word => {
            v.drain(pos..word_next(chars, &b, pos));
            kind = Kind::Other;
            pos
        }
        KeyCode::Backspace => {
            let from = prev(&b, pos);
            v.drain(from..pos);
            kind = Kind::Back;
            from
        }
        KeyCode::Delete => {
            v.drain(pos..next(&b, pos));
            kind = Kind::Fwd;
            pos
        }
        KeyCode::Left if word => word_prev(chars, &b, pos),
        KeyCode::Right if word => word_next(chars, &b, pos),
        KeyCode::Left => prev(&b, pos),
        KeyCode::Right => next(&b, pos),
        KeyCode::Up | KeyCode::Down => {
            let rs = rows(chars, &b, room, pos);
            let (row, col) = locate(chars, &rs, pos);
            let goal = want.unwrap_or(col);
            keep = Some(goal);
            let target = if key.code == KeyCode::Up {
                row.checked_sub(1)
            } else {
                (row + 1 < rs.len()).then_some(row + 1)
            };
            match target {
                Some(t) => pos_at(chars, &b, &rs, t, goal),
                None if key.code == KeyCode::Up => 0,
                None => chars.len(),
            }
        }
        KeyCode::Home if ctrl => 0,
        KeyCode::End if ctrl => chars.len(),
        KeyCode::Home | KeyCode::End => {
            let ls = lines(chars);
            let (s, e) = ls[ls.iter().rposition(|(s, _)| *s <= pos).unwrap_or(0)];
            if key.code == KeyCode::Home { s } else { e }
        }
        _ => return None,
    };
    Some(Edit {
        chars: v,
        pos: to,
        want: keep,
        kind,
    })
}

impl<M> TextAreaW<M> {
    fn pos(&self) -> usize {
        let p = self
            .cursor
            .0
            .pos
            .get()
            .map_or(self.chars.len(), |p| p.min(self.chars.len()));
        snap(&bounds(&self.chars), p)
    }

    /// The wrap width of the last render (no wrap before the first).
    fn last_room(&self) -> usize {
        match self.cursor.0.width.get() {
            0 => usize::MAX,
            w => self.room(u16::try_from(w).unwrap_or(u16::MAX)),
        }
    }

    /// The wrap width for a field `w` columns wide.
    fn room(&self, w: u16) -> usize {
        if self.wrap {
            usize::from(w).max(1)
        } else {
            usize::MAX
        }
    }

    fn used(&self, chars: &[char]) -> usize {
        self.measure
            .as_ref()
            .map_or_else(|| byte_len(chars), |f| f(&chars.iter().collect::<String>()))
    }

    /// Whether `e` grows the text past the limit (shrinking an over-long value is fine).
    fn over(&self, e: &Edit) -> bool {
        self.max_bytes.is_some_and(|m| {
            let n = self.used(&e.chars);
            n > m && n > self.used(&self.chars)
        })
    }

    fn set_pos(&self, pos: usize, want: Option<usize>) {
        let end = pos == self.chars.len();
        // A never-set cursor keeps meaning "end", so only record it once it left the end.
        if self.cursor.0.pos.get().is_some() || !end {
            self.cursor.0.pos.set(Some(pos));
        }
        self.cursor.0.want.set(want);
    }

    fn commit(&self, e: Edit) -> M {
        let st = &self.cursor.0;
        if e.chars == self.chars {
            st.last.set(Kind::Move);
        } else {
            // Typing, Backspace and Delete runs coalesce into the step that began them.
            if e.kind == Kind::Other || e.kind != st.last.get() {
                let mut u = st.undo.borrow_mut();
                u.push((self.chars.clone(), self.pos()));
                if u.len() > HISTORY {
                    u.remove(0);
                }
            }
            st.redo.borrow_mut().clear();
            st.last.set(e.kind);
        }
        self.set_pos(e.pos, e.want);
        (self.on_change)(e.chars.into_iter().collect())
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
                to.borrow_mut().push((self.chars.clone(), self.pos()));
                self.set_pos(pos.min(chars.len()), None);
                (self.on_change)(chars.into_iter().collect())
            }
            None => (self.on_change)(self.chars.iter().collect()),
        }
    }
}

impl<M: Clone> Widget<M> for TextAreaW<M> {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let base = cx.style();
        let room = usize::from(area.width);
        let h = usize::from(area.height);
        if self.chars.is_empty() {
            let muted = base.fg(cx.theme.color(Role::Muted));
            buf.set_stringn(area.x, area.y, &self.placeholder, room, muted);
        }
        let b = bounds(&self.chars);
        let pos = self.pos();
        let rs = rows(&self.chars, &b, self.room(area.width), pos);
        let (row, _) = locate(&self.chars, &rs, pos);
        let st = &self.cursor.0;
        let mut top = st.top.get().min(rs.len().saturating_sub(1));
        if row < top {
            top = row;
        } else if row >= top + h {
            top = row + 1 - h;
        }
        st.top.set(top);
        st.width.set(room);
        let rstart = rs[row].0;
        let mut left = 0;
        if !self.wrap {
            left = snap(&b, rstart + st.left.get().min(pos - rstart));
            while left < pos && width(&self.chars[left..pos]) + 1 > room {
                left = next(&b, left);
            }
            st.left.set(left - rstart);
        }
        for (r, (s, e)) in rs.iter().enumerate().skip(top).take(h) {
            let y = area.y + u16::try_from(r - top).unwrap_or(0);
            let mut x = 0usize;
            let skip = if self.wrap {
                *s
            } else {
                snap(&b, *s + st.left.get()).max(*s)
            };
            for w in b.windows(2).filter(|w| w[0] >= skip && w[1] <= *e) {
                let cw = width(&self.chars[w[0]..w[1]]).max(1);
                if x + cw > room {
                    break;
                }
                let g: String = self.chars[w[0]..w[1]].iter().collect();
                buf.set_string(area.x + u16::try_from(x).unwrap_or(0), y, g, base);
                x += cw;
            }
        }
        if cx.state.focused {
            let from = if self.wrap { rstart } else { left };
            let x = width(&self.chars[from..pos]);
            let under = self.chars.get(pos).filter(|c| **c != '\n');
            let w = under.map_or(1, |_| width(&self.chars[pos..next(&b, pos)]).max(1));
            if let (Ok(dx), Ok(dy)) = (u16::try_from(x), u16::try_from(row - top))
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
                    .map(|(s, e)| width(&self.chars[*s..*e]))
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
        let mut ins: Vec<char> = text
            .replace("\r\n", "\n")
            .replace('\r', "\n")
            .replace('\t', "    ")
            .chars()
            .filter(|c| *c == '\n' || !c.is_control())
            .collect();
        if ins.is_empty() {
            return None;
        }
        let at = self.pos();
        let splice = |ins: &[char], k: usize| {
            let mut v = self.chars.clone();
            v.splice(at..at, ins[..k].iter().copied());
            v
        };
        if let Some(m) = self.max_bytes {
            let keep = clip(&ins, |k| self.used(&splice(&ins, k)) <= m);
            ins.truncate(keep);
            if ins.is_empty() {
                return Some(self.commit(Edit::same(&self.chars, at, None)));
            }
        }
        let to = at + ins.len();
        Some(self.commit(Edit {
            chars: splice(&ins, ins.len()),
            pos: to,
            want: None,
            kind: Kind::Other,
        }))
    }

    fn on_mouse(&self, ev: &Mouse) -> Option<M> {
        let room = self.room(ev.area.width);
        if let Some(w) = ev.wheel() {
            let k = KeyEvent::new(
                if w > 0 { KeyCode::Down } else { KeyCode::Up },
                KeyModifiers::NONE,
            );
            let mut e = Edit::same(&self.chars, self.pos(), self.cursor.0.want.get());
            for _ in 0..3 {
                e = edit(&e.chars, e.pos, e.want, &k, room)?;
            }
            return Some(self.commit(e));
        }
        if !ev.is_click() {
            return None;
        }
        let (lx, ly) = ev.local()?;
        let b = bounds(&self.chars);
        let rs = rows(&self.chars, &b, room, self.pos());
        let row = (self.cursor.0.top.get() + usize::from(ly)).min(rs.len() - 1);
        let mut shown = rs.clone();
        if !self.wrap {
            let skip = snap(&b, rs[row].0 + self.cursor.0.left.get());
            shown[row].0 = skip.min(rs[row].1);
        }
        let to = pos_at(&self.chars, &b, &shown, row, usize::from(lx));
        Some(self.commit(Edit::same(&self.chars, to, None)))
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
        if pressed(key)
            && key.modifiers.contains(KeyModifiers::CONTROL)
            && !key.modifiers.contains(KeyModifiers::ALT)
            && let KeyCode::Char(c) = key.code
        {
            let shift = key.modifiers.contains(KeyModifiers::SHIFT);
            match c {
                'z' if !shift => return Some(self.travel(false)),
                'Z' | 'z' | 'y' | 'Y' => return Some(self.travel(true)),
                _ => {}
            }
        }
        // No terminal width here: Up/Down in a key handler follow the last rendered rows.
        let e = edit(
            &self.chars,
            self.pos(),
            self.cursor.0.want.get(),
            key,
            self.last_room(),
        )?;
        if self.over(&e) {
            return Some(self.commit(Edit::same(
                &self.chars,
                self.pos(),
                self.cursor.0.want.get(),
            )));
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
        let e = edit(&cs(s), pos, None, &k(code), usize::MAX).unwrap();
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
        let a = edit(&t, 3, None, &k(KeyCode::Down), usize::MAX).unwrap();
        assert_eq!(a.pos, 6);
        let b = edit(&t, a.pos, a.want, &k(KeyCode::Down), usize::MAX).unwrap();
        assert_eq!(b.pos, 10);
        assert_eq!(run("ab", 1, KeyCode::Up).1, 0);
        assert_eq!(run("ab", 1, KeyCode::Down).1, 2);
        let ctrl = KeyEvent::new(KeyCode::End, KeyModifiers::CONTROL);
        assert_eq!(
            edit(&cs("a\nb"), 0, None, &ctrl, usize::MAX).unwrap().pos,
            3
        );
    }

    #[test]
    fn ctrl_chars_and_other_keys_pass() {
        assert!(edit(&cs("a"), 0, None, &k(KeyCode::Tab), usize::MAX).is_none());
        let c = KeyEvent::new(KeyCode::Char('a'), KeyModifiers::CONTROL);
        assert!(edit(&cs("a"), 0, None, &c, usize::MAX).is_none());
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

    fn key(code: KeyCode, m: KeyModifiers) -> KeyEvent {
        KeyEvent::new(code, m)
    }

    #[test]
    fn word_moves_and_deletes() {
        let t = cs("foo bar baz");
        let alt = |c| key(c, KeyModifiers::ALT);
        assert_eq!(
            edit(&t, 11, None, &alt(KeyCode::Left), usize::MAX)
                .unwrap()
                .pos,
            8
        );
        assert_eq!(
            edit(&t, 0, None, &alt(KeyCode::Right), usize::MAX)
                .unwrap()
                .pos,
            3
        );
        let w = edit(
            &t,
            7,
            None,
            &key(KeyCode::Char('w'), KeyModifiers::CONTROL),
            usize::MAX,
        )
        .unwrap();
        assert_eq!(
            (w.chars.iter().collect::<String>(), w.pos),
            ("foo  baz".into(), 4)
        );
        let b = edit(&t, 11, None, &alt(KeyCode::Backspace), usize::MAX).unwrap();
        assert_eq!(b.chars.iter().collect::<String>(), "foo bar ");
        let d = edit(
            &t,
            3,
            None,
            &key(KeyCode::Delete, KeyModifiers::CONTROL),
            usize::MAX,
        )
        .unwrap();
        assert_eq!(
            (d.chars.iter().collect::<String>(), d.pos),
            ("foo baz".into(), 3)
        );
    }

    #[test]
    fn graphemes_move_and_delete_whole() {
        let t = cs("ae\u{301}👨‍👩‍👧");
        assert_eq!(
            edit(&t, 3, None, &k(KeyCode::Left), usize::MAX)
                .unwrap()
                .pos,
            1
        );
        assert_eq!(
            edit(&t, 1, None, &k(KeyCode::Right), usize::MAX)
                .unwrap()
                .pos,
            3
        );
        let b = edit(&t, 3, None, &k(KeyCode::Backspace), usize::MAX).unwrap();
        assert_eq!(b.chars.iter().collect::<String>(), "a👨‍👩‍👧");
        let d = edit(&t, 3, None, &k(KeyCode::Delete), usize::MAX).unwrap();
        assert_eq!(d.chars.iter().collect::<String>(), "ae\u{301}");
    }

    #[test]
    fn undo_redo_coalesce_typing() {
        let c = TextCursor::default();
        let build = |v: &str| -> Node<String> { textarea(v, "", |s| s).cursor(&c).id("t") };
        let ch = |x| k(KeyCode::Char(x));
        let mut v = String::new();
        for x in ['a', 'b', 'c'] {
            v = build(&v).on_key(&ch(x)).unwrap();
        }
        v = build(&v).on_key(&k(KeyCode::Enter)).unwrap();
        v = build(&v).on_key(&ch('d')).unwrap();
        assert_eq!(v, "abc\nd");
        let ctrl = |x| key(KeyCode::Char(x), KeyModifiers::CONTROL);
        v = build(&v).on_key(&ctrl('z')).unwrap();
        assert_eq!(v, "abc\n");
        v = build(&v).on_key(&ctrl('z')).unwrap();
        assert_eq!(v, "abc");
        v = build(&v).on_key(&ctrl('z')).unwrap();
        assert_eq!(v, "");
        assert_eq!(build(&v).on_key(&ctrl('z')), Some(String::new()));
        v = build(&v).on_key(&ctrl('y')).unwrap();
        assert_eq!(v, "abc");
        v = build(&v).on_key(&ctrl('y')).unwrap();
        assert_eq!(v, "abc\n");
        // A new edit drops the redo branch.
        v = build(&v).on_key(&ch('x')).unwrap();
        assert_eq!(build(&v).on_key(&ctrl('y')), Some(v.clone()));
        c.clear_history();
        assert_eq!(build(&v).on_key(&ctrl('z')), Some(v));
    }

    #[test]
    fn soft_wrap_renders_rows_and_cursor_follows() {
        let c = TextCursor::default();
        let n: Node<String> = textarea("abcdefg", "", |s| s)
            .cursor(&c)
            .class("h-3")
            .id("t");
        assert_eq!(render_to_string(&n, 3, 3).unwrap(), "abc\ndef\ng");
        // The cursor is on the third row; with two rows only, the view scrolls to it.
        let n: Node<String> = textarea("abcdefg", "", |s| s)
            .cursor(&c)
            .class("h-2")
            .id("t");
        assert_eq!(render_to_string(&n, 3, 2).unwrap(), "def\ng");
        assert_eq!(c.top(), 1);
        // No wrap: one row, scrolled sideways to the cursor.
        let n: Node<String> = textarea("abcdefg", "", |s| s)
            .wrap(false)
            .class("h-1")
            .id("t");
        assert_eq!(render_to_string(&n, 3, 1).unwrap(), "fg");
    }

    #[test]
    fn wrapped_up_down_move_by_row() {
        let t = cs("abcdefg");
        let up = edit(&t, 5, None, &k(KeyCode::Up), 3).unwrap();
        assert_eq!(up.pos, 2);
        let down = edit(&t, 1, None, &k(KeyCode::Down), 3).unwrap();
        assert_eq!(down.pos, 4);
        // Wide chars: two cells each, so 3 columns hold one char and a half.
        let w = cs("日本語");
        assert_eq!(rows(&w, &bounds(&w), 4, 0), vec![(0, 2), (2, 3)]);
    }

    #[test]
    fn full_row_gets_a_row_for_the_cursor() {
        let t = cs("abc");
        assert_eq!(rows(&t, &bounds(&t), 3, 3), vec![(0, 3), (3, 3)]);
        assert_eq!(rows(&t, &bounds(&t), 3, 1), vec![(0, 3)]);
    }

    #[test]
    fn click_on_wrapped_row() {
        let c = TextCursor::default();
        let n: Node<String> = textarea("abcdefg", "", |s| s)
            .cursor(&c)
            .class("h-3")
            .id("t");
        render_to_string(&n, 3, 3).unwrap();
        let ev = crate::events::Mouse::new(
            ratatui::crossterm::event::MouseEventKind::Down(
                ratatui::crossterm::event::MouseButton::Left,
            ),
            1,
            1,
            Rect::new(0, 0, 3, 3),
        );
        assert_eq!(n.handle_mouse(&ev), Some("abcdefg".into()));
        assert_eq!(c.get(), Some(4));
    }

    #[test]
    fn custom_measure_limits_edits_and_clips_paste() {
        let json = |s: &str| s.len() + s.matches('"').count();
        let n: Node<String> = textarea("a", "", |s| s).max_bytes(4).max_by(json).id("t");
        // `"` costs 2: "a" + `"` = 3, a second `"` would be 5.
        assert_eq!(n.on_key(&k(KeyCode::Char('"'))), Some("a\"".into()));
        let n: Node<String> = textarea("a\"", "", |s| s).max_bytes(4).max_by(json).id("t");
        assert_eq!(n.on_key(&k(KeyCode::Char('"'))), Some("a\"".into()));
        // Paste clips on the measure, not on bytes: `"` x3 would be 6 units.
        let n: Node<String> = textarea("", "", |s| s).max_bytes(4).max_by(json).id("t");
        assert_eq!(n.on_paste("\"\"\"x"), Some("\"\"".into()));
    }

    #[test]
    fn paste_clips_on_a_grapheme() {
        let n: Node<String> = textarea("", "", |s| s).max_bytes(5).id("t");
        // "e" + combining accent is 3 bytes; the next cluster would pass 5.
        assert_eq!(n.on_paste("e\u{301}e\u{301}"), Some("e\u{301}".into()));
    }

    #[test]
    fn counter_with_measure() {
        let n: Node = byte_counter_with(7, Some(10));
        assert_eq!(render_to_string(&n, 8, 1).unwrap(), "7/10");
    }
}
