use std::cell::{Cell, RefCell};
use std::rc::Rc;

use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use ratatui::layout::{Direction, Rect};
use ratatui::style::Modifier;

use super::graphemes::{bounds, clip, next, prev, snap, width, word_next, word_prev};
use super::support::{plain, pressed};
use crate::class::Role;
use crate::events::Mouse;
use crate::keys::Chord;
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
    // The fixed end of a selection (the caret is the moving end).
    anchor: Cell<Option<usize>>,
    // Last copied or cut text; shared by every handle of this cursor.
    clipboard: RefCell<Option<String>>,
    // Top row chosen by the mouse wheel; the caret does not drag the view back until an edit.
    free_top: Cell<Option<usize>>,
    // Total rows and visible rows as of the last render.
    rows: Cell<usize>,
    height: Cell<usize>,
    // Start (in chars) of every displayed row as of the last render.
    row_starts: RefCell<Vec<usize>>,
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

    /// The selected char range as `(start, end)` with `start < end`, or `None` when nothing
    /// is selected.
    pub fn selection(&self) -> Option<(usize, usize)> {
        let (a, p) = (self.0.anchor.get()?, self.0.pos.get()?);
        (a != p).then(|| (a.min(p), a.max(p)))
    }

    /// Selects from `anchor` to `caret` (both in chars; the caret ends up at `caret`).
    pub fn select(&self, anchor: usize, caret: usize) {
        self.0.anchor.set(Some(anchor));
        self.0.pos.set(Some(caret));
        self.0.want.set(None);
        self.0.free_top.set(None);
    }

    /// The text of the last Ctrl-C or Ctrl-X, so the app can forward it to the system
    /// clipboard (see [`write_clipboard_copy`](super::write_clipboard_copy)). Ctrl-V pastes it.
    pub fn clipboard(&self) -> Option<String> {
        self.0.clipboard.borrow().clone()
    }

    /// Total displayed rows (a wrapped line counts as several) as of the last render.
    pub fn rows(&self) -> usize {
        self.0.rows.get()
    }

    /// The offset (in `char`s from the start of the text, the unit of [`get`](Self::get)) at
    /// which each displayed row starts, as of the last render: one entry per row, so a wrapped
    /// line has several. For a host that hit-tests marks of its own in the text (a checkbox at
    /// the start of a line). Empty before the first render.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{TextCursor, textarea};
    ///
    /// let c = TextCursor::default();
    /// let n: Node<String> = textarea("abcdefg\nhi", "", |s| s).cursor(&c).class("h-4").id("t");
    /// render_to_string(&n, 3, 4).unwrap();
    /// assert_eq!(c.row_starts(), vec![0, 3, 6, 8]);
    /// ```
    pub fn row_starts(&self) -> Vec<usize> {
        self.0.row_starts.borrow().clone()
    }

    /// Visible rows as of the last render.
    pub fn height(&self) -> usize {
        self.0.height.get()
    }

    /// Whether rows are scrolled out of view above (for a scroll indicator).
    pub fn more_above(&self) -> bool {
        self.0.top.get() > 0
    }

    /// Whether rows are scrolled out of view below.
    pub fn more_below(&self) -> bool {
        self.0.top.get() + self.0.height.get() < self.0.rows.get()
    }

    /// Replaces the chars `range` of `text` (the text the textarea currently shows) with `with`
    /// and returns the new text, for a host that owns the text and edits it from outside (a
    /// checkbox toggle, a completion). It is one undo step (Ctrl-Z restores `text` and the
    /// cursor, Ctrl-Y redoes), it breaks any typing run, and it clears the redo history and the
    /// selection. The cursor lands after `with`. The range is in chars, clamped to the text;
    /// an edit that changes nothing records no step. Store the returned text and pass this
    /// cursor to the next [`TextArea::cursor`].
    ///
    /// ```
    /// use cascivo_tui::widgets::TextCursor;
    ///
    /// let c = TextCursor::default();
    /// assert_eq!(c.replace("a [ ] b", 2..5, "[x]"), "a [x] b");
    /// assert_eq!(c.get(), Some(5));
    /// ```
    pub fn replace(&self, text: &str, range: std::ops::Range<usize>, with: &str) -> String {
        let st = &self.0;
        let old: Vec<char> = text.chars().collect();
        let end = range.end.min(old.len());
        let start = range.start.min(end);
        let mut new = old.clone();
        let ins: Vec<char> = with.chars().collect();
        let to = start + ins.len();
        new.splice(start..end, ins);
        let out: String = new.iter().collect();
        if new != old {
            let before = st.pos.get().map_or(old.len(), |p| p.min(old.len()));
            let mut u = st.undo.borrow_mut();
            u.push((old, before));
            if u.len() > HISTORY {
                u.remove(0);
            }
            st.redo.borrow_mut().clear();
            st.last.set(Kind::Other);
        }
        st.pos.set(Some(to));
        st.want.set(None);
        st.anchor.set(None);
        st.free_top.set(None);
        out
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
    word: bool,
    caret_cell: bool,
    submit_keys: Option<Vec<Chord>>,
    submit_fn: Option<SubmitFn>,
    tab_width: Option<usize>,
    on_copy: Option<Rc<dyn Fn(String) -> M>>,
    class: String,
}

type Measure = Rc<dyn Fn(&str) -> usize>;
type SubmitFn = Rc<dyn Fn(&KeyEvent) -> bool>;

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
/// inserts in one `on_change` (`\r\n` becomes `\n`, tabs become four spaces (see [`tab_width`](TextArea::tab_width)), other control
/// characters are dropped). A left click moves the cursor; the wheel scrolls the view three
/// rows without moving the cursor (the next key, edit or click snaps back to it; the hardware
/// cursor is not shown while the cursor is out of view). While focused it asks for the
/// terminal's hardware cursor.
///
/// Ctrl-U deletes from the cursor to the start of the line, Ctrl-K to its end (at the end it
/// joins the next line). Shift with a movement key extends a selection (Ctrl-A selects all);
/// typing, Enter, Backspace, Delete and paste replace or delete it as one undo step. Ctrl-C
/// copies, Ctrl-X cuts and Ctrl-V pastes the [`TextCursor::clipboard`]; with no selection
/// Ctrl-C and Ctrl-X pass through. See [`on_copy`](TextArea::on_copy). Scroll state for an
/// indicator is on [`TextCursor`] (`rows`, `height`, `more_above`, `more_below`).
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
        word: false,
        caret_cell: false,
        submit_keys: None,
        submit_fn: None,
        tab_width: Some(4),
        on_copy: None,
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

    /// Breaks rows after the last space that fits instead of between any two clusters (implies
    /// [`wrap`](TextArea::wrap)); a word longer than the width still breaks mid-word. Cursor
    /// movement by row follows the same breaks.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::textarea;
    ///
    /// let n: Node<String> = textarea("ab cd", "", |s| s).word_wrap(true).class("h-2").id("n");
    /// assert_eq!(render_to_string(&n, 4, 2).unwrap(), "ab\ncd");
    /// ```
    #[must_use]
    pub fn word_wrap(mut self, on: bool) -> Self {
        self.word = on;
        if on {
            self.wrap = true;
        }
        self
    }

    /// Keeps the last column of every wrapped row free, so the caret always has a cell at
    /// the end of a row whose text fills the field (with [`word_wrap`](Self::word_wrap) the
    /// caret before a space that hangs past the edge has none otherwise). Text wraps one
    /// column earlier; a caret still past the edge (after several hanging spaces) is drawn
    /// on the last column. No effect without [`wrap`](Self::wrap).
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::{TextCursor, textarea};
    /// use ratatui::{buffer::Buffer, layout::Rect};
    ///
    /// let c = TextCursor::default();
    /// c.set(4); // after "abcd", before the space
    /// let n: Node<String> = textarea("abcd efgh", "", |s| s)
    ///     .word_wrap(true)
    ///     .caret_cell(true)
    ///     .cursor(&c)
    ///     .class("h-2")
    ///     .id("n");
    /// let area = Rect::new(0, 0, 5, 2);
    /// let out = render(&n, area, &mut Buffer::empty(area), &Theme::default(), Some("n")).unwrap();
    /// assert_eq!(out.cursor, Some((4, 0)));
    /// ```
    #[must_use]
    pub fn caret_cell(mut self, on: bool) -> Self {
        self.caret_cell = on;
        self
    }

    /// Fires [`on_submit`](Self::on_submit) on `chord` instead of Ctrl-Enter / Alt-Enter.
    /// Call it again to add more chords. With plain `enter` as a submit key, Enter sends and
    /// Shift-Enter still inserts a newline; with your own chord (`ctrl+s`), Enter keeps
    /// inserting newlines.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::textarea;
    ///
    /// let enter = Chord::parse("enter").unwrap();
    /// let n: Node<String> = textarea("hi", "", |s| s)
    ///     .on_submit("send".into())
    ///     .submit_key(enter)
    ///     .id("n");
    /// assert_eq!(n.on_key(&enter.to_key_event()), Some("send".into()));
    /// let shift = Chord::parse("shift+enter").unwrap().to_key_event();
    /// assert_eq!(n.on_key(&shift), Some("hi\n".into()));
    /// ```
    #[must_use]
    pub fn submit_key(mut self, chord: Chord) -> Self {
        self.submit_keys.get_or_insert_with(Vec::new).push(chord);
        self
    }

    /// Fires [`on_submit`](Self::on_submit) when `f` returns `true` for a key, for a chord the
    /// host builds at run time (a config's `ctrl+s` alias per terminal). Like
    /// [`submit_key`](Self::submit_key) it replaces the default Ctrl/Alt-Enter, ignores key
    /// repeats (`f` sees presses only), and combines with any `submit_key` chords (either
    /// submits). A later call replaces the earlier closure.
    ///
    /// ```
    /// use cascivo_tui::prelude::*;
    /// use cascivo_tui::widgets::textarea;
    /// use ratatui::crossterm::event::KeyCode;
    ///
    /// let _: Node<String> = textarea("", "", |s| s)
    ///     .on_submit("send".into())
    ///     .submit_key_fn(|k| k.code == KeyCode::F(5))
    ///     .id("t");
    /// ```
    #[must_use]
    pub fn submit_key_fn(mut self, f: impl Fn(&KeyEvent) -> bool + 'static) -> Self {
        self.submit_fn = Some(Rc::new(f));
        self
    }

    /// What a pasted tab becomes: `Some(n)` is `n` spaces (default `Some(4)`; `Some(0)` drops
    /// tabs), `None` keeps the tab char.
    #[must_use]
    pub fn tab_width(mut self, width: Option<usize>) -> Self {
        self.tab_width = width;
        self
    }

    /// Emits `f(selected text)` on Ctrl-C instead of the unchanged value, so the app can send
    /// the text to the system clipboard. The text is also kept in
    /// [`TextCursor::clipboard`] either way.
    #[must_use]
    pub fn on_copy(mut self, f: impl Fn(String) -> M + 'static) -> Self {
        self.on_copy = Some(Rc::new(f));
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
                word: t.word,
                caret_cell: t.caret_cell,
                submit_keys: t.submit_keys,
                submit_fn: t.submit_fn,
                tab_width: t.tab_width,
                on_copy: t.on_copy,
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
    word: bool,
    caret_cell: bool,
    submit_keys: Option<Vec<Chord>>,
    submit_fn: Option<SubmitFn>,
    tab_width: Option<usize>,
    on_copy: Option<Rc<dyn Fn(String) -> M>>,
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

/// Like [`byte_counter_with`], but measures `value` itself at render time with `measure`, so
/// the app states the measure once. To share one closure with
/// [`TextArea::max_by`], clone an `Rc`:
/// `let m = Rc::new(f); textarea(..).max_by({ let m = m.clone(); move |s| m(s) })` and
/// `byte_counter_by(v, max, { let m = m.clone(); move |s| m(s) })`.
///
/// ```
/// use cascivo_tui::prelude::*;
/// use cascivo_tui::widgets::byte_counter_by;
///
/// let n: Node = byte_counter_by("say \"hi\"", Some(8), |s| s.len() + s.matches('"').count());
/// assert_eq!(render_to_string(&n, 8, 1).unwrap(), "10/8");
/// ```
pub fn byte_counter_by<M>(
    value: impl Into<String>,
    max: Option<usize>,
    measure: impl Fn(&str) -> usize + 'static,
) -> Node<M> {
    Node::leaf(
        "",
        CounterW {
            value: value.into(),
            max,
            measure: Rc::new(measure),
        },
    )
}

struct CounterW {
    value: String,
    max: Option<usize>,
    measure: Measure,
}

impl CounterW {
    /// The label and whether the limit is reached.
    fn label(&self) -> (String, bool) {
        let used = (self.measure)(&self.value);
        let label = self
            .max
            .map_or_else(|| used.to_string(), |m| format!("{used}/{m}"));
        (label, self.max.is_some_and(|m| used >= m))
    }
}

impl<M> Widget<M> for CounterW {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let (label, full) = self.label();
        let role = if full { Role::Danger } else { Role::Muted };
        let style = cx.style().fg(cx.theme.color(role));
        buf.set_stringn(area.x, area.y, label, usize::from(area.width), style);
    }

    fn intrinsic(&self, axis: Direction) -> u16 {
        match axis {
            Direction::Vertical => 1,
            Direction::Horizontal => u16::try_from(str_width(&self.label().0)).unwrap_or(u16::MAX),
        }
    }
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
#[cfg(test)]
fn rows(chars: &[char], b: &[usize], room: usize, pos: usize) -> Vec<(usize, usize)> {
    split(chars, b, room, pos, false)
}

/// [`rows`] with the break style: `word` prefers the position after the last space (a space
/// never starts a break itself, it hangs at the row's end) and falls back to a cluster break
/// for a word wider than the row. Rendering and cursor movement both go through here, so
/// they cannot disagree about where a row ends.
fn split(chars: &[char], b: &[usize], room: usize, pos: usize, word: bool) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    for (s, e) in lines(chars) {
        let mut rs = s;
        let mut x = 0;
        let mut after_space = None;
        for w in b.windows(2).filter(|w| w[0] >= s && w[1] <= e) {
            let cw = width(&chars[w[0]..w[1]]).max(1);
            let space = word && chars[w[0]] == ' ';
            if !space && x + cw > room && x > 0 {
                if let Some(at) = after_space.filter(|a| *a > rs) {
                    out.push((rs, at));
                    rs = at;
                    x = width(&chars[at..w[0]]);
                }
                if x + cw > room && x > 0 {
                    out.push((rs, w[0]));
                    rs = w[0];
                    x = 0;
                }
                after_space = None;
            }
            x += cw;
            if space {
                after_space = Some(w[1]);
            }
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

/// The `(start, end)` of the logical line holding `pos`.
fn line_at(chars: &[char], pos: usize) -> (usize, usize) {
    let ls = lines(chars);
    ls[ls.iter().rposition(|(s, _)| *s <= pos).unwrap_or(0)]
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

#[cfg(test)]
fn edit(
    chars: &[char],
    pos: usize,
    want: Option<usize>,
    key: &KeyEvent,
    room: usize,
) -> Option<Edit> {
    edit_with(chars, pos, want, key, room, false)
}

/// Applies an editing/moving key with the cursor at `pos`; `room` is the wrap width
/// (`usize::MAX` for none) and `wrap_words` the row-break style (see [`split`]). `None` when the
/// key is not ours.
fn edit_with(
    chars: &[char],
    pos: usize,
    want: Option<usize>,
    key: &KeyEvent,
    room: usize,
    wrap_words: bool,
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
        KeyCode::Char('u') if key.modifiers == KeyModifiers::CONTROL => {
            let from = line_at(chars, pos).0;
            v.drain(from..pos);
            kind = Kind::Other;
            from
        }
        KeyCode::Char('k') if key.modifiers == KeyModifiers::CONTROL => {
            let end = line_at(chars, pos).1;
            // At the end of a line the "rest of the line" is the newline, like emacs.
            v.drain(
                pos..if end == pos {
                    (pos + 1).min(chars.len())
                } else {
                    end
                },
            );
            kind = Kind::Other;
            pos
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
            let rs = split(chars, &b, room, pos, wrap_words);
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
            let (s, e) = line_at(chars, pos);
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
            let reserve = u16::from(self.caret_cell && w > 1);
            usize::from(w - reserve).max(1)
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

    /// The selection as a non-empty, ordered char range clamped to the text.
    fn sel(&self) -> Option<(usize, usize)> {
        let a = self.cursor.0.anchor.get()?;
        let a = snap(&bounds(&self.chars), a.min(self.chars.len()));
        let p = self.pos();
        (a != p).then(|| (a.min(p), a.max(p)))
    }

    fn selected(&self, (a, z): (usize, usize)) -> String {
        self.chars[a..z].iter().collect()
    }

    /// The text without the range `(a, z)`.
    fn without(&self, (a, z): (usize, usize)) -> Vec<char> {
        let mut v = self.chars.clone();
        v.drain(a..z);
        v
    }

    /// An edit that replaces the selection `r` (one undo step).
    fn replace_sel(&self, r: (usize, usize)) -> Edit {
        Edit {
            chars: self.without(r),
            pos: r.0,
            want: None,
            kind: Kind::Other,
        }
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
        st.anchor.set(None);
        st.free_top.set(None);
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
        st.anchor.set(None);
        st.free_top.set(None);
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
        let rs = split(&self.chars, &b, self.room(area.width), pos, self.word);
        let (row, _) = locate(&self.chars, &rs, pos);
        let st = &self.cursor.0;
        let mut top = st.top.get().min(rs.len().saturating_sub(1));
        if let Some(free) = st.free_top.get() {
            // Wheel scrolling: the caret may be out of view.
            top = free.min(rs.len().saturating_sub(h));
            st.free_top.set(Some(top));
        } else if row < top {
            top = row;
        } else if row >= top + h {
            top = row + 1 - h;
        }
        st.top.set(top);
        st.rows.set(rs.len());
        *st.row_starts.borrow_mut() = rs.iter().map(|r| r.0).collect();
        st.height.set(h);
        st.width.set(room);
        let sel = self.sel();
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
                let style = if sel.is_some_and(|(a, z)| w[0] >= a && w[0] < z) {
                    base.add_modifier(Modifier::REVERSED)
                } else {
                    base
                };
                buf.set_string(area.x + u16::try_from(x).unwrap_or(0), y, g, style);
                x += cw;
            }
        }
        if cx.state.focused && (top..top + h).contains(&row) {
            let from = if self.wrap { rstart } else { left };
            let mut x = width(&self.chars[from..pos]);
            if self.caret_cell && self.wrap {
                x = x.min(room.saturating_sub(1));
            }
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
        let tab = self
            .tab_width
            .map_or_else(|| "\t".to_owned(), |n| " ".repeat(n));
        let mut ins: Vec<char> = text
            .replace("\r\n", "\n")
            .replace('\r', "\n")
            .replace('\t', &tab)
            .chars()
            .filter(|c| *c == '\n' || (*c == '\t' && self.tab_width.is_none()) || !c.is_control())
            .collect();
        if ins.is_empty() {
            return None;
        }
        // A selection is replaced: splice into the text without it.
        let (base, at) = match self.sel() {
            Some(r) => (self.without(r), r.0),
            None => (self.chars.clone(), self.pos()),
        };
        let splice = |ins: &[char], k: usize| {
            let mut v = base.clone();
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
        let st = &self.cursor.0;
        if let Some(w) = ev.wheel() {
            // Scroll the view only; the caret and the text stay put.
            let max = st.rows.get().saturating_sub(st.height.get());
            let from = st.free_top.get().unwrap_or_else(|| st.top.get());
            let to = if w > 0 {
                (from + 3).min(max)
            } else {
                from.saturating_sub(3)
            };
            st.free_top.set(Some(to));
            return Some((self.on_change)(self.chars.iter().collect()));
        }
        if !ev.is_click() {
            return None;
        }
        let (lx, ly) = ev.local()?;
        let b = bounds(&self.chars);
        let rs = split(&self.chars, &b, room, self.pos(), self.word);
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
        // A held send key repeats with kitty key reporting; only the first press submits.
        let first = key.kind != KeyEventKind::Repeat;
        if self.submit_keys.is_some() || self.submit_fn.is_some() {
            if let Some(m) = &self.on_submit
                && pressed(key)
                && first
                && (self.submit_keys.iter().flatten().any(|c| c.matches(key))
                    || self.submit_fn.as_ref().is_some_and(|f| f(key)))
            {
                return Some(m.clone());
            }
        } else if pressed(key)
            && first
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
                'a' if !shift => {
                    let m = self.commit(Edit::same(&self.chars, self.chars.len(), None));
                    self.cursor.select(0, self.chars.len());
                    return Some(m);
                }
                'c' | 'x' if !shift => {
                    let r = self.sel()?;
                    let text = self.selected(r);
                    *self.cursor.0.clipboard.borrow_mut() = Some(text.clone());
                    if c == 'x' {
                        return Some(self.commit(self.replace_sel(r)));
                    }
                    return Some(match &self.on_copy {
                        Some(f) => f(text),
                        None => (self.on_change)(self.chars.iter().collect()),
                    });
                }
                'v' if !shift => {
                    let text = self.cursor.clipboard()?;
                    return self.on_paste(&text);
                }
                _ => {}
            }
        }
        if pressed(key)
            && let Some(r) = self.sel()
        {
            // Edits over a selection replace it in one undo step.
            let e = match key.code {
                KeyCode::Backspace | KeyCode::Delete => Some(self.replace_sel(r)),
                KeyCode::Char(c) if plain(key) && !c.is_control() => {
                    edit_with(&self.without(r), r.0, None, key, usize::MAX, false)
                }
                KeyCode::Enter if plain(key) => {
                    edit_with(&self.without(r), r.0, None, key, usize::MAX, false)
                }
                _ => None,
            };
            if let Some(mut e) = e {
                e.kind = Kind::Other;
                if self.over(&e) {
                    return Some(self.commit(Edit::same(&self.chars, self.pos(), None)));
                }
                return Some(self.commit(e));
            }
        }
        let extend = pressed(key)
            && key.modifiers.contains(KeyModifiers::SHIFT)
            && matches!(
                key.code,
                KeyCode::Left
                    | KeyCode::Right
                    | KeyCode::Up
                    | KeyCode::Down
                    | KeyCode::Home
                    | KeyCode::End
            );
        if extend {
            let a = self.cursor.0.anchor.get().unwrap_or_else(|| self.pos());
            let e = edit_with(
                &self.chars,
                self.pos(),
                self.cursor.0.want.get(),
                key,
                self.last_room(),
                self.word,
            )?;
            let m = self.commit(e);
            self.cursor.0.anchor.set(Some(a));
            return Some(m);
        }
        // No terminal width here: Up/Down in a key handler follow the last rendered rows.
        let e = edit_with(
            &self.chars,
            self.pos(),
            self.cursor.0.want.get(),
            key,
            self.last_room(),
            self.word,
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

    fn ctl(c: char) -> KeyEvent {
        key(KeyCode::Char(c), KeyModifiers::CONTROL)
    }

    fn shift(code: KeyCode) -> KeyEvent {
        key(code, KeyModifiers::SHIFT)
    }

    #[test]
    fn ctrl_u_and_k_kill_line_halves() {
        let t = cs("ab\ncdef\ngh");
        let u = edit(&t, 5, None, &ctl('u'), usize::MAX).unwrap();
        assert_eq!(
            (u.chars.iter().collect::<String>(), u.pos),
            ("ab\nef\ngh".into(), 3)
        );
        let kk = edit(&t, 5, None, &ctl('k'), usize::MAX).unwrap();
        assert_eq!(
            (kk.chars.iter().collect::<String>(), kk.pos),
            ("ab\ncd\ngh".into(), 5)
        );
        // At the end of a line Ctrl-K joins the next one; at the very end it does nothing.
        let j = edit(&t, 2, None, &ctl('k'), usize::MAX).unwrap();
        assert_eq!(j.chars.iter().collect::<String>(), "abcdef\ngh");
        let end = edit(&t, 11, None, &ctl('k'), usize::MAX).unwrap();
        assert_eq!(end.chars.iter().collect::<String>(), "ab\ncdef\ngh");
    }

    #[test]
    fn ctrl_u_k_are_one_undo_step() {
        let c = TextCursor::default();
        let build = |v: &str| -> Node<String> { textarea(v, "", |s| s).cursor(&c).id("t") };
        c.set(2);
        let v = build("abcd").on_key(&ctl('u')).unwrap();
        assert_eq!(v, "cd");
        assert_eq!(build(&v).on_key(&ctl('z')), Some("abcd".into()));
    }

    #[test]
    fn shift_moves_select_and_plain_moves_clear() {
        let c = TextCursor::default();
        let build = |v: &str| -> Node<String> { textarea(v, "", |s| s).cursor(&c).id("t") };
        c.set(1);
        build("abcd").on_key(&shift(KeyCode::Right));
        build("abcd").on_key(&shift(KeyCode::Right));
        assert_eq!(c.selection(), Some((1, 3)));
        build("abcd").on_key(&shift(KeyCode::Left));
        assert_eq!(c.selection(), Some((1, 2)));
        build("abcd").on_key(&k(KeyCode::Right));
        assert_eq!(c.selection(), None);
        // Word and document variants extend too.
        c.set(0);
        build("ab cd").on_key(&key(
            KeyCode::Right,
            KeyModifiers::SHIFT | KeyModifiers::CONTROL,
        ));
        assert_eq!(c.selection(), Some((0, 2)));
        build("ab cd").on_key(&key(
            KeyCode::End,
            KeyModifiers::SHIFT | KeyModifiers::CONTROL,
        ));
        assert_eq!(c.selection(), Some((0, 5)));
    }

    #[test]
    fn select_all_and_typing_replaces_in_one_undo_step() {
        let c = TextCursor::default();
        let build = |v: &str| -> Node<String> { textarea(v, "", |s| s).cursor(&c).id("t") };
        build("abc").on_key(&ctl('a'));
        assert_eq!(c.selection(), Some((0, 3)));
        let v = build("abc").on_key(&k(KeyCode::Char('x'))).unwrap();
        assert_eq!(v, "x");
        assert_eq!(c.selection(), None);
        assert_eq!(build(&v).on_key(&ctl('z')), Some("abc".into()));
        c.select(1, 2);
        assert_eq!(
            build("abc").on_key(&k(KeyCode::Backspace)),
            Some("ac".into())
        );
        c.select(2, 0);
        assert_eq!(c.selection(), Some((0, 2)));
        assert_eq!(build("abc").on_key(&k(KeyCode::Enter)), Some("\nc".into()));
        c.select(0, 1);
        assert_eq!(build("abc").on_paste("zz"), Some("zzbc".into()));
        c.select(0, 1);
        assert_eq!(build("abc").on_key(&k(KeyCode::Delete)), Some("bc".into()));
    }

    #[test]
    fn copy_cut_paste_use_the_shared_clipboard() {
        let c = TextCursor::default();
        let build = |v: &str| -> Node<String> { textarea(v, "", |s| s).cursor(&c).id("t") };
        // Nothing selected: the keys bubble.
        assert_eq!(build("abc").on_key(&ctl('c')), None);
        assert_eq!(build("abc").on_key(&ctl('x')), None);
        assert_eq!(build("abc").on_key(&ctl('v')), None);
        c.select(0, 2);
        assert_eq!(build("abc").on_key(&ctl('c')), Some("abc".into()));
        assert_eq!(c.clipboard().as_deref(), Some("ab"));
        c.select(1, 3);
        assert_eq!(build("abc").on_key(&ctl('x')), Some("a".into()));
        assert_eq!(c.clipboard().as_deref(), Some("bc"));
        c.set(1);
        assert_eq!(build("a").on_key(&ctl('v')), Some("abc".into()));
        // Clones share the clipboard.
        assert_eq!(c.clone().clipboard().as_deref(), Some("bc"));
    }

    #[test]
    fn on_copy_gets_the_selection() {
        let c = TextCursor::default();
        let n: Node<String> = textarea("hello", "", |s| s)
            .cursor(&c)
            .on_copy(|s| format!("copied:{s}"))
            .id("t");
        c.select(1, 3);
        assert_eq!(n.on_key(&ctl('c')), Some("copied:el".into()));
    }

    #[test]
    fn selection_renders_reversed() {
        let c = TextCursor::default();
        c.select(1, 3);
        let n: Node<String> = textarea("abcd", "", |s| s).cursor(&c).class("h-1").id("t");
        let area = Rect::new(0, 0, 4, 1);
        let mut out = Buffer::empty(area);
        crate::layout::render(&n, area, &mut out, &crate::theme::Theme::default(), None).unwrap();
        let rev = |x| out[(x, 0)].modifier.contains(Modifier::REVERSED);
        assert!(!rev(0) && rev(1) && rev(2) && !rev(3));
    }

    #[test]
    fn scroll_state_is_exposed() {
        let c = TextCursor::default();
        assert!(!c.more_above() && !c.more_below());
        let n: Node<String> = textarea("a\nb\nc\nd", "", |s| s)
            .cursor(&c)
            .class("h-2")
            .id("t");
        render_to_string(&n, 4, 2).unwrap();
        assert_eq!((c.rows(), c.height(), c.top()), (4, 2, 2));
        assert!(c.more_above() && !c.more_below());
        c.set(0);
        render_to_string(&n, 4, 2).unwrap();
        assert!(!c.more_above() && c.more_below());
    }

    fn wheel(down: bool) -> crate::events::Mouse {
        use ratatui::crossterm::event::MouseEventKind;
        crate::events::Mouse::new(
            if down {
                MouseEventKind::ScrollDown
            } else {
                MouseEventKind::ScrollUp
            },
            0,
            0,
            Rect::new(0, 0, 4, 2),
        )
    }

    #[test]
    fn wheel_scrolls_without_moving_the_caret() {
        let c = TextCursor::default();
        let text = "1\n2\n3\n4\n5\n6\n7\n8";
        let n: Node<String> = textarea(text, "", |s| s).cursor(&c).class("h-2").id("t");
        c.set(0);
        render_to_string(&n, 4, 2).unwrap();
        assert_eq!(c.top(), 0);
        assert_eq!(n.handle_mouse(&wheel(true)), Some(text.into()));
        assert_eq!(c.get(), Some(0));
        assert_eq!(render_to_string(&n, 4, 2).unwrap(), "4\n5");
        // Clamped to rows - height.
        for _ in 0..5 {
            n.handle_mouse(&wheel(true));
        }
        assert_eq!(render_to_string(&n, 4, 2).unwrap(), "7\n8");
        n.handle_mouse(&wheel(false));
        assert_eq!(render_to_string(&n, 4, 2).unwrap(), "4\n5");
        // A key snaps back to the caret.
        n.on_key(&k(KeyCode::Right));
        assert_eq!(render_to_string(&n, 4, 2).unwrap(), "1\n2");
    }

    #[test]
    fn word_wrap_breaks_after_spaces() {
        let t = cs("hello world foo");
        let b = bounds(&t);
        assert_eq!(split(&t, &b, 8, 0, true), vec![(0, 6), (6, 12), (12, 15)]);
        // Default keeps the grapheme break.
        assert_eq!(split(&t, &b, 8, 0, false), vec![(0, 8), (8, 15)]);
        // A word wider than the row still breaks mid-word.
        let l = cs("abcdefgh ij");
        assert_eq!(
            split(&l, &bounds(&l), 4, 0, true),
            vec![(0, 4), (4, 9), (9, 11)]
        );
        // Up/Down use the same rows.
        let u = edit_with(&t, 8, None, &k(KeyCode::Up), 8, true).unwrap();
        assert_eq!(u.pos, 2);
    }

    #[test]
    fn word_wrap_renders() {
        let n: Node<String> = textarea("hello world", "", |s| s)
            .word_wrap(true)
            .class("h-2")
            .id("t");
        assert_eq!(render_to_string(&n, 8, 2).unwrap(), "hello\nworld");
    }

    #[test]
    fn counter_by_measures_at_render() {
        let json = |s: &str| s.len() + s.matches('"').count();
        let a: Node = byte_counter_by("say \"hi\"", Some(8), json);
        let b: Node = byte_counter_with(json("say \"hi\""), Some(8));
        assert_eq!(
            render_to_string(&a, 8, 1).unwrap(),
            render_to_string(&b, 8, 1).unwrap()
        );
        let n: Node = byte_counter_by("ab", None, str::len);
        assert_eq!(render_to_string(&n, 8, 1).unwrap(), "2");
    }

    fn caret(n: &Node<String>, w: u16, h: u16) -> Option<(u16, u16)> {
        let area = Rect::new(0, 0, w, h);
        let t = crate::theme::Theme::default();
        crate::layout::render(n, area, &mut Buffer::empty(area), &t, Some("t"))
            .unwrap()
            .cursor
    }

    #[test]
    fn caret_cell_keeps_a_cell_at_a_full_row_end() {
        let c = TextCursor::default();
        c.set(4);
        let mk = |on: bool| -> Node<String> {
            textarea("abcd efgh", "", |s| s)
                .word_wrap(true)
                .caret_cell(on)
                .cursor(&c)
                .class("h-2")
                .id("t")
        };
        // Width 4: "abcd" fills the row and its space hangs past the edge, so the caret
        // after `d` has no cell.
        assert_eq!(caret(&mk(false), 4, 2), None);
        // Reserved: text wraps at 3, the caret lands on a visible cell.
        assert!(caret(&mk(true), 4, 3).is_some_and(|(x, _)| x < 4));
        // Width 5 reserves the fifth column: "abcd" fits, the caret sits in that column.
        assert_eq!(caret(&mk(true), 5, 2), Some((4, 0)));
        assert_eq!(render_to_string(&mk(true), 5, 2).unwrap(), "abcd\nefgh");
        // Several hanging spaces: the caret is drawn on the last column, not lost.
        c.set(6);
        let n: Node<String> = textarea("abcd   efgh", "", |s| s)
            .word_wrap(true)
            .caret_cell(true)
            .cursor(&c)
            .class("h-2")
            .id("t");
        assert_eq!(caret(&n, 5, 2), Some((4, 0)));
        // Grapheme wrap too: "abcdefgh" in 5 columns breaks at 4.
        c.set(0);
        let n: Node<String> = textarea("abcdefgh", "", |s| s)
            .caret_cell(true)
            .cursor(&c)
            .class("h-2")
            .id("t");
        assert_eq!(render_to_string(&n, 5, 2).unwrap(), "abcd\nefgh");
    }

    #[test]
    fn submit_ignores_key_repeat() {
        let n: Node<String> = textarea("ab", "", |s| s)
            .on_submit("SUB".into())
            .submit_key(Chord::parse("ctrl+s").unwrap())
            .id("t");
        let mut ev = KeyEvent::new(KeyCode::Char('s'), KeyModifiers::CONTROL);
        assert_eq!(n.on_key(&ev), Some("SUB".into()));
        ev.kind = KeyEventKind::Repeat;
        assert_eq!(n.on_key(&ev), None);
        // The default chord too.
        let n: Node<String> = textarea("ab", "", |s| s).on_submit("SUB".into()).id("t");
        let mut ev = KeyEvent::new(KeyCode::Enter, KeyModifiers::CONTROL);
        ev.kind = KeyEventKind::Repeat;
        assert_eq!(n.on_key(&ev), None);
    }

    #[test]
    fn replace_is_one_undo_step() {
        let c = TextCursor::default();
        let t = c.replace("a [ ] b", 2..5, "[x]");
        assert_eq!(t, "a [x] b");
        assert_eq!(c.get(), Some(5)); // after the inserted text
        let build = |v: &str| -> Node<String> { textarea(v, "", |s| s).cursor(&c).id("t") };
        let undo = KeyEvent::new(KeyCode::Char('z'), KeyModifiers::CONTROL);
        assert_eq!(build(&t).on_key(&undo), Some("a [ ] b".into()));
        let redo = KeyEvent::new(KeyCode::Char('y'), KeyModifiers::CONTROL);
        assert_eq!(build("a [ ] b").on_key(&redo), Some("a [x] b".into()));
    }

    #[test]
    fn replace_clamps_and_breaks_typing_runs() {
        let c = TextCursor::default();
        assert_eq!(c.replace("abc", 2..99, "Z"), "abZ");
        assert_eq!(c.replace("abc", 9..9, "!"), "abc!");
        assert_eq!(c.replace("abc", 1..1, ""), "abc"); // no change: no step
        c.clear_history();
        c.set(2);
        let build = |v: &str| -> Node<String> { textarea(v, "", |s| s).cursor(&c).id("t") };
        let a = build("ab").on_key(&KeyEvent::new(KeyCode::Char('c'), KeyModifiers::NONE));
        assert_eq!(a, Some("abc".into()));
        let t = c.replace("abc", 0..1, "X"); // typing run then replace: two steps
        assert_eq!(t, "Xbc");
        let undo = KeyEvent::new(KeyCode::Char('z'), KeyModifiers::CONTROL);
        assert_eq!(build(&t).on_key(&undo), Some("abc".into()));
        assert_eq!(build("abc").on_key(&undo), Some("ab".into()));
    }

    #[test]
    fn replace_drops_selection_and_redo() {
        let c = TextCursor::default();
        c.select(0, 2);
        c.replace("abcd", 1..2, "x");
        assert_eq!(c.selection(), None);
    }

    #[test]
    fn submit_key_fn_decides_the_chord() {
        let n: Node<String> = textarea("ab", "", |s| s)
            .on_submit("SUB".into())
            .submit_key_fn(|k| k.code == KeyCode::F(5))
            .id("t");
        assert_eq!(
            n.on_key(&KeyEvent::new(KeyCode::F(5), KeyModifiers::NONE)),
            Some("SUB".into())
        );
        // It replaces the default Ctrl-Enter, like submit_key.
        let ce = KeyEvent::new(KeyCode::Enter, KeyModifiers::CONTROL);
        assert_ne!(n.on_key(&ce), Some("SUB".into()));
        let mut rep = KeyEvent::new(KeyCode::F(5), KeyModifiers::NONE);
        rep.kind = KeyEventKind::Repeat;
        assert_eq!(n.on_key(&rep), None);
        // Chords and the closure combine.
        let n: Node<String> = textarea("ab", "", |s| s)
            .on_submit("SUB".into())
            .submit_key(Chord::parse("ctrl+s").unwrap())
            .submit_key_fn(|k| k.code == KeyCode::F(5))
            .id("t");
        assert_eq!(
            n.on_key(&KeyEvent::new(KeyCode::Char('s'), KeyModifiers::CONTROL)),
            Some("SUB".into())
        );
        assert_eq!(
            n.on_key(&KeyEvent::new(KeyCode::F(5), KeyModifiers::NONE)),
            Some("SUB".into())
        );
    }

    #[test]
    fn paste_tab_width_option() {
        let paste = |w: Option<Option<usize>>| {
            let mut t = textarea("", "", |s| s);
            if let Some(w) = w {
                t = t.tab_width(w);
            }
            let n: Node<String> = t.id("t");
            n.on_paste("a\tb")
        };
        assert_eq!(paste(None), Some("a    b".into())); // default: four spaces
        assert_eq!(paste(Some(Some(2))), Some("a  b".into()));
        assert_eq!(paste(Some(Some(0))), Some("ab".into()));
        assert_eq!(paste(Some(None)), Some("a\tb".into())); // kept
    }

    #[test]
    fn row_starts_follow_wrap() {
        let c = TextCursor::default();
        assert!(c.row_starts().is_empty());
        let n: Node<String> = textarea("abcdefg\nhi", "", |s| s)
            .cursor(&c)
            .class("h-4")
            .id("t");
        render_to_string(&n, 3, 4).unwrap();
        assert_eq!(c.row_starts(), vec![0, 3, 6, 8]);
    }

    #[test]
    fn submit_key_replaces_ctrl_enter() {
        let enter = Chord::parse("enter").unwrap();
        let n: Node<String> = textarea("ab", "", |s| s)
            .on_submit("SUB".into())
            .submit_key(Chord::parse("ctrl+s").unwrap())
            .submit_key(enter)
            .id("t");
        let ctrl_s = KeyEvent::new(KeyCode::Char('s'), KeyModifiers::CONTROL);
        assert_eq!(n.on_key(&ctrl_s), Some("SUB".into()));
        assert_eq!(n.on_key(&k(KeyCode::Enter)), Some("SUB".into()));
        // Ctrl-Enter no longer submits; it is not an editing key either.
        let ctrl = KeyEvent::new(KeyCode::Enter, KeyModifiers::CONTROL);
        assert_eq!(n.on_key(&ctrl), None);
        let shift = KeyEvent::new(KeyCode::Enter, KeyModifiers::SHIFT);
        assert_eq!(n.on_key(&shift), Some("ab\n".into()));
        // Own chord only: Enter still inserts a newline.
        let n: Node<String> = textarea("ab", "", |s| s)
            .on_submit("SUB".into())
            .submit_key(Chord::parse("ctrl+s").unwrap())
            .id("t");
        assert_eq!(n.on_key(&k(KeyCode::Enter)), Some("ab\n".into()));
        assert_eq!(n.on_key(&ctrl_s), Some("SUB".into()));
        // Without on_submit the chord is an ordinary key: Enter edits.
        let n: Node<String> = textarea("ab", "", |s| s).submit_key(enter).id("t");
        assert_eq!(n.on_key(&k(KeyCode::Enter)), Some("ab\n".into()));
    }
}
