<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/using-cascivo-tui.md
  registry v1.15.1 · generated 2026-12-18
-->

# Using cascivo-tui

`cascivo-tui` is the cascivo design system for the terminal: a small widget toolkit on
[ratatui](https://ratatui.rs). You describe a screen as a tree of nodes styled with utility
**class strings** (`"col gap-1 p-1 border rounded text-accent"`), and the crate lays it out and
paints it with one of twelve cascivo **themes**. Apps follow one pattern: state, a pure `view`,
and `update` for messages. Class strings are validated, so a typo is an error with a suggestion,
not a silent no-op.

MSRV: Rust 1.88 (ratatui 0.30 requires it).

The terminal sets the font, not the app. To use the cascivo one, see
[Using Cascivo Mono in the terminal](/docs/using-cascivo-mono-in-the-terminal.md).

## Quickstart

```toml
[dependencies]
cascivo-tui = "0.1"
```

A counter. `+` adds one, `q` quits, `ctrl+c` always quits.

```rust,no_run
use cascivo_tui::prelude::*;

#[derive(Clone)]
enum Msg {
    Inc,
    Quit,
}

struct Counter(i32);

impl App for Counter {
    type Msg = Msg;

    fn update(&mut self, msg: Msg) -> Cmd<Msg> {
        match msg {
            Msg::Inc => {
                self.0 += 1;
                Cmd::none()
            }
            Msg::Quit => Cmd::Quit,
        }
    }

    fn view(&self) -> Node<Msg> {
        col("p-1", [text(format!("count: {}", self.0)).into()])
    }

    fn keys(&self) -> Keymap<Msg> {
        Keymap::new().bind("+", "add", Msg::Inc).bind("q", "quit", Msg::Quit)
    }
}

fn main() -> Result<(), TuiError> {
    run(Counter(0))
}
```

The full reference app is `crates/cascivo-tui/examples/dashboard.rs` (logic in
`examples/support/mod.rs`): three tabs, a table, a log list, a restart modal, toasts and live
theme switching. Run it with `cargo run -p cascivo-tui --example dashboard`.

## Mental model

- **MVU.** `App` has an associated `Msg` type (`Clone + 'static`). `update(msg)` changes state and
  returns a `Cmd`. `view()` builds the whole tree from state; it is called per draw and per key, so
  keep it pure. There is no retained widget state: scroll position and text cursors live in the
  app (`Scroll`, `Cursor` handles), selection indexes are plain fields.
- **Node tree.** `Node<M>` is a container (`col`, `row`) or a leaf (`text`, a widget). Children are
  passed as arrays; a `Text` converts with `.into()`. Builders return the node, so chain
  `.class("...")`, `.id("...")`, `.title("...")` on it.
- **Class strings.** Whitespace-separated utility tokens (see the class table). They are parsed
  once and cached. Unknown tokens, out-of-range numbers and a variant on a class that cannot take
  one are errors, never ignored.
- **Messages out of widgets.** Widgets do not mutate anything. A button holds a message value
  (`button("Save", Msg::Save)`); lists, tables and tabs take a `Fn(usize) -> Msg`; inputs take a
  `Fn(String) -> Msg`. The runtime feeds the message to `update`.
- **`Cmd`.** `Cmd::none()`, `Cmd::Quit`, `Cmd::Msg(m)` (feed back straight away, depth-limited),
  `Cmd::tick(ms, m)` (deliver once after a delay), `Cmd::batch([..])`, `Cmd::SetTheme(name)`.
  `App::init` runs once before the first draw and may return a `Cmd` too.
  - Focus: `Cmd::focus(id)`, `Cmd::FocusNext`, `Cmd::FocusPrev`. They apply after the next
    `view`, so `update` can show a field and focus it in one step. An id not in the ring is ignored.
  - Async: `Cmd::task(|| Msg::Loaded(fetch()))` runs the closure on a worker thread and sends its
    result to `update`. `run`/`run_with` therefore need `Msg: Send`. `TestApp` runs tasks inline.
    `Cmd` is not `Clone` because a task closure cannot be cloned.
  - Themes: `Cmd::NextTheme` / `Cmd::PrevTheme` cycle `Theme::names()` order. Override
    `App::theme_changed(&mut self, name) -> Cmd<Msg>` (default no-op) to learn the active theme:
    it runs before `init` with the starting theme (`RunOptions::theme` or `CASCIVO_THEME`), and
    after every theme command.
- **Layout.** `col` stacks children top to bottom, `row` left to right, using ratatui's `Layout`.
  A leaf takes its intrinsic size; a container with no size class takes its intrinsic size too
  (a `row` is as tall as its tallest child, a `col` as tall as its children plus gaps) unless a
  child grows or is sized `full`/`a/b`, in which case it takes the free space. `grow` shares
  leftover space, `w-N`/`h-N` fix a size in cells. Wrapping `text` measures its height at the
  width on offer (`truncate`/`nowrap` stay one row per line). Children that do not fit are
  clipped, never overlapped. Frames narrower than 80 columns apply `narrow:` classes.

```rust
use cascivo_tui::prelude::*;

// The one-line row keeps one line; only the body grows. Wrapped text keeps its tail.
let n: Node = col(
    "",
    [
        text("tabs").into(),
        row("gap-1", [text("a").into(), text("b").into()]),
        col("grow border", [text("one two three four").into()]),
    ],
);
let screen = render_to_string(&n, 8, 6).unwrap();
assert_eq!(screen.lines().nth(1), Some("a b"));
assert_eq!(screen.lines().nth(2), Some("┌──────┐"));
let wrapped: Node = col("", [text("one two three four").into(), text("x").into()]);
assert_eq!(render_to_string(&wrapped, 6, 6).unwrap(), "one\ntwo\nthree\nfour\nx");
```

## Class table

`N` is an integer 0..=64 (`grow-N`: 0..=16; `w-N`, `min-w-N`, `max-w-N`: 0..=512). `row` and `col` are node kinds chosen by the builder,
not classes. Conflicting tokens resolve last-wins (`w-4 w-8` is width 8); text modifiers
(`bold italic`) and border sides (`border-t border-l`) accumulate. Role names use the snake names
below: `text-accent_fg`, `bg-surface2`, `border-border_strong`. This table is checked against
`cascivo_tui::class::VOCABULARY` by `tests/docs.rs`.

| Class                                                                                                                                                                                                                                                 | Meaning                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `gap-N`                                                                                                                                                                                                                                               | Cells between children.                                                                                                                                                                                                                                                                                                        |
| `p-N` `px-N` `py-N` `pt-N` `pr-N` `pb-N` `pl-N`                                                                                                                                                                                                       | Padding in cells: all, horizontal, vertical, top, right, bottom, left.                                                                                                                                                                                                                                                         |
| `w-N` `h-N`                                                                                                                                                                                                                                           | Fixed width / height in cells.                                                                                                                                                                                                                                                                                                 |
| `w-full` `h-full`                                                                                                                                                                                                                                     | Fill the parent along that axis.                                                                                                                                                                                                                                                                                               |
| `w-1/2` `w-1/3` `w-2/3` `w-1/4` `w-3/4` `w-4/5` `w-9/10`                                                                                                                                                                                              | Fraction of the parent width.                                                                                                                                                                                                                                                                                                  |
| `h-1/2` `h-1/3` `h-2/3` `h-1/4` `h-3/4` `h-4/5` `h-9/10`                                                                                                                                                                                              | Fraction of the parent height.                                                                                                                                                                                                                                                                                                 |
| `min-w-N` `min-h-N` `max-w-N` `max-h-N`                                                                                                                                                                                                               | Lower / upper bounds in cells.                                                                                                                                                                                                                                                                                                 |
| `grow` `grow-N`                                                                                                                                                                                                                                       | Share leftover main-axis space (`grow` is `grow-1`).                                                                                                                                                                                                                                                                           |
| `shrink-0`                                                                                                                                                                                                                                            | Keep the intrinsic size.                                                                                                                                                                                                                                                                                                       |
| `justify-start` `justify-center` `justify-end` `justify-between` `justify-around` `justify-evenly`                                                                                                                                                    | Main-axis distribution (default `justify-start`).                                                                                                                                                                                                                                                                              |
| `items-start` `items-center` `items-end` `items-stretch`                                                                                                                                                                                              | Cross-axis alignment (default `items-stretch`).                                                                                                                                                                                                                                                                                |
| `border`                                                                                                                                                                                                                                              | Border on all sides.                                                                                                                                                                                                                                                                                                           |
| `border-none`                                                                                                                                                                                                                                         | Clear all border sides.                                                                                                                                                                                                                                                                                                        |
| `border-t` `border-r` `border-b` `border-l` `border-x` `border-y`                                                                                                                                                                                     | Individual sides; they accumulate.                                                                                                                                                                                                                                                                                             |
| `rounded`                                                                                                                                                                                                                                             | Rounded corner style; combine with `border`.                                                                                                                                                                                                                                                                                   |
| `border-double` `border-thick` `border-plain`                                                                                                                                                                                                         | Border line style.                                                                                                                                                                                                                                                                                                             |
| `border-bg` `border-surface` `border-surface2` `border-border` `border-border_strong` `border-fg` `border-muted` `border-accent` `border-accent_fg` `border-success` `border-warning` `border-danger` `border-info` `border-focus` `border-selection` | Border colour from a theme role. A framed node's title takes this colour and is bold only with `border-thick` / `border-double`; without it the title is accent + bold.                                                                                                                                                        |
| `text-fg` `text-muted` `text-accent` `text-accent_fg` `text-success` `text-warning` `text-danger` `text-info`                                                                                                                                         | Text colour from a theme role.                                                                                                                                                                                                                                                                                                 |
| `border-custom-N` `text-custom-N` `bg-custom-N`                                                                                                                                                                                                       | App-defined colour slot `N` (0..=255), set with `Theme::with_custom(n, (r, g, b))`; quantized like the built-in roles unless `with_custom_at(n, rgb, ansi256, ansi16)` fixes the 256/16-colour value, and `with_custom_for("light", n, rgb)` gives a palette its own value (re-chosen on every theme switch); `fg` when unset. |
| `bg-bg` `bg-surface` `bg-surface2` `bg-accent` `bg-selection` `bg-success` `bg-warning` `bg-danger` `bg-info`                                                                                                                                         | Background colour from a theme role.                                                                                                                                                                                                                                                                                           |
| `bold` `italic` `underline` `strike` `dim` `reverse`                                                                                                                                                                                                  | Text modifiers; they accumulate.                                                                                                                                                                                                                                                                                               |
| `text-left` `text-center` `text-right`                                                                                                                                                                                                                | Text alignment.                                                                                                                                                                                                                                                                                                                |
| `truncate` `wrap` `nowrap`                                                                                                                                                                                                                            | Overflow handling for text.                                                                                                                                                                                                                                                                                                    |
| `scroll-y` `clip`                                                                                                                                                                                                                                     | Scroll or clip overflowing content vertically.                                                                                                                                                                                                                                                                                 |
| `hidden`                                                                                                                                                                                                                                              | Skip the node entirely.                                                                                                                                                                                                                                                                                                        |

Variants prefix any colour, modifier or layout token: `focus:`, `hover:` (pointer over a node with an id; needs `RunOptions::mouse`), `selected:`, `disabled:` (state
variants, colour and modifier tokens only) and `narrow:` (frames under 80 columns). Example:
`"bg-surface focus:bg-accent focus:text-accent_fg narrow:p-0"`.

Theme roles: `bg`, `surface`, `surface2`, `border`, `border_strong`, `fg`, `muted`, `accent`,
`accent_fg`, `success`, `warning`, `danger`, `info`, `focus`, `selection`.

## Widgets

All widgets are in `cascivo_tui::prelude::*` (and the crate root). Widgets that take input join the
focus ring only once they have an `.id("...")`. Builders that return a struct (`list`, `table`,
`input`) convert into a node with `.into()` or by ending the chain with `.id(..)`.

### text, col, row, spacer

```rust
use cascivo_tui::prelude::*;

let n: Node = col(
    "gap-1 p-1",
    [
        text("Revenue").bold().into(),
        row("gap-2", [text("left").into(), spacer(), text("right").muted().into()]),
    ],
);
assert!(render_to_string(&n, 20, 4).unwrap().contains("Revenue"));
```

`col(class, children)`, `row(class, children)`, `spacer()`, `text(s)` with `.class(..)`,
`.bold()`, `.muted()`.

### heading

`heading(s: impl Into<String>) -> Node<M>`: bold, accent-coloured text.

```rust
use cascivo_tui::prelude::*;

let n: Node = heading("Title");
assert_eq!(n.classes(), "bold text-accent");
```

### card

`card(title: &str, class: &str, children: impl Into<Vec<Node<M>>>) -> Node<M>`: a rounded, bordered
surface with the title on the top border.

```rust
use cascivo_tui::prelude::*;

let n: Node = card("Stats", "", [text("ok").into()]);
assert_eq!(n.border_title(), Some("Stats"));
```

### button

`button(label: &str, on_press: M) -> Node<M>` where `M: Clone + 'static`. Enter or Space while
focused emits a clone of `on_press`. Needs an id to be focusable.

```rust
use cascivo_tui::prelude::*;

let n: Node<&str> = button("Save", "save").id("save");
assert!(n.is_focusable());
assert_eq!(render_to_string(&n, 10, 1).unwrap(), " Save");
```

### input

`input(value: &str, placeholder: &str, on_change: impl Fn(String) -> M) -> Input<M>`. Builder
methods: `.on_submit(msg)`, `.cursor(&Cursor)`, `.class(..)`, `.id(..)`. Typing, Backspace, Delete,
Left, Right, Home and End all emit `on_change(new_value)`; store whatever it gives you. Keep one
`Cursor` in the app and pass it on every build, otherwise the cursor stays at the end. The input
has no built-in padding: add `.class("px-1")` for an inset, so a label and `gap-1` read `Name: Ada`.

```rust
use cascivo_tui::prelude::*;

let n: Node<String> = input("héllo", "name", |s| s).id("name");
assert_eq!(render_to_string(&n, 10, 1).unwrap(), "héllo");

let cursor = Cursor::default();
cursor.set(2);
assert_eq!(cursor.get(), Some(2));
```

### textarea

`textarea(value, placeholder, on_change) -> TextArea<M>`; builder `.on_submit(msg)`,
`.cursor(&TextCursor)`, `.class("h-6")`, `.id(..)`. Give it a height (`h-N`). Typing and Enter (a
newline) insert; Backspace, Delete, arrows (Up/Down keep their column), Home/End (Ctrl for the whole
text) edit and move; every key emits `on_change(new_value)`, so store what you get. Keep one
`TextCursor` in the app (it also holds the undo history). Long lines soft-wrap at the width, cut
between grapheme clusters (`.wrap(false)` scrolls sideways instead); the view scrolls to keep the
cursor visible and Up/Down go by displayed row. Editing and moves are by grapheme cluster, so an
accent or a ZWJ emoji is one step. Ctrl/Alt+Left/Right move by word; Ctrl-W and Ctrl/Alt+Backspace
delete the word before the cursor, Ctrl/Alt+Delete the one after; Ctrl-Z undoes, Ctrl-Y (or
Ctrl-Shift-Z) redoes, with a run of typing as one step (`TextCursor::clear_history`).
`on_submit` fires on Ctrl-Enter / Alt-Enter. It is a text owner: typing and paste reach it first,
a paste is one `on_change` (`\r\n` → `\n`, tab → four spaces). Click moves the cursor, the wheel
moves it three lines; it sets the hardware cursor while focused.

`.max_bytes(n)` (also on `input`) caps the text at `n` UTF-8 bytes: an edit past it is rejected
(the unchanged value is emitted), a paste is clipped to the room left on a char boundary, and
deleting always works. `byte_counter(value, Some(n))` is a live `used/max` label (`text-danger`
at the limit) to put beside it. When the stored form differs (JSON escapes), `.max_by(|s: &str|
-> usize)` replaces the byte count (the limit is still `.max_bytes(n)`; a paste is clipped against
it) and `byte_counter_with(used, Some(max))` shows it. `input` edits by grapheme cluster too.

```rust
use cascivo_tui::prelude::*;

let n: Node<String> = textarea("ab\ncd", "notes", |s| s).class("h-2").id("n");
assert_eq!(render_to_string(&n, 6, 2).unwrap(), "ab\ncd");
```

### select

`select(items, value: Option<usize>, |i| Msg) -> Select<M>`; builder `.open(is_open, |o| Msg)`,
`.highlight(i, |i| Msg)`, `.placeholder(..)`, `.scroll(&Scroll)`, `.id(..)`. The app owns `value`,
`open` and the highlight. Closed: Enter/Space/Up/Down open it. Open: arrows/`j`/`k` move the
highlight, Enter/Space choose it, Esc closes. Click the first line to toggle, click an option to
choose it; the wheel moves the highlight. The options unfold _in place_ (the node is `1 + items`
rows tall when open), so there is no floating popup; a click outside does not close it unless you
do that in `App::mouse`. Close it in your `on_choose` handler.

```rust
use cascivo_tui::prelude::*;

let items = vec!["red".to_owned(), "green".to_owned()];
let n: Node<usize> = select(items, Some(1), |i| i).open(true, |_| 0).id("c");
assert_eq!(render_to_string(&n, 12, 3).unwrap(), "green ▴\n  red\n› green ✓");
```

### filter

`filter(query, placeholder, |s| Msg) -> Filter<M>`; builder `.on_close(msg)`, `.scorer(f)`,
`.class(..)`. A one-line "type to filter" field that never takes focus: it is a text owner, so
typing, Backspace and paste edit the query while a `list`/`tree` below keeps the arrows and Enter.
Esc clears a non-empty query, then emits `on_close`; Ctrl-U clears. `.rank(&items)` returns the
matching indices, best first, using the scorer (default `fuzzy_score`: case-insensitive
subsequence, bonuses for consecutive and word-start matches). Plug in your own
`Fn(&str, &str) -> Option<i64>`. Free functions: `fuzzy_score`, `filter_rank`.

```rust
use cascivo_tui::prelude::*;

let f = filter("op", "filter", |s: String| s);
assert_eq!(f.rank(&["stop", "open", "close"]), vec![1, 0]);
```

### command_palette

`command_palette(commands: Vec<Command<M>>, query, selected, on_query, on_select, on_close)
-> Palette<M>`; `Command::new(label, msg).hint("Ctrl-P")`; builder `.title(..)`, `.scorer(f)`.
A centred modal with a filter field over the matching commands (same scorer and Esc rule as
`filter`: clear, then close). Letters, Backspace and paste edit the query; Up/Down move the
highlight (`on_select(visible_index)`; the index is into the _visible_ rows, so reset it to 0 when
the query changes); Enter or a second click runs the command's message. Close it in that handler.
Add it as the last child while your `open` flag is set.

### list

`list(items: Vec<String>, selected: usize, on_select: impl Fn(usize) -> M) -> List<M>`. `j`/`k`/
Down/Up emit `on_select(index)` and clamp at the ends. Builder: `.on_activate(Fn(usize) -> M)` for
Enter, `.scroll(&Scroll)`, `.class(..)`, `.id(..)`. Keep one `Scroll` in the app.

`list_rows(Vec<Row>, selected, on_select)` takes rows built with `Row::new(label)` plus optional
`.status("✓11")` (any width; the column is as wide as the widest status), `.secondary("path")`
(muted, cut before the label) and `.tail("(3)")` (right edge, never cut). When the row is
narrow the label is cut first; status and tail keep their width.

Context menu: `List::on_context(|row, x, y| Msg)` emits on a right click over a row (instead of
only selecting it). Store the row and position, then add `context_menu(items, (x, y), selected,
on_select, on_close)` as the last child of a screen-sized root. `items` is a `Vec<Command<M>>`
the app builds from the row's kind, so each kind gets its own entries. It is an `At` overlay that
traps focus: arrows move, Enter or a second click runs the entry, Esc or an outside click closes.

```rust
use cascivo_tui::prelude::*;

let n: Node<usize> = list(vec!["a".into(), "b".into(), "c".into()], 1, |i| i).id("files");
assert_eq!(render_to_string(&n, 6, 2).unwrap(), "  a\n› b");
```

### table

`table(header: &[&str], rows: Vec<Vec<String>>, widths: &[Col], selected: usize, on_select: impl Fn(usize) -> M) -> Table<M>`.
`Col::Grow(n)` shares space, `Col::Fixed(n)` is n cells; a column with no `Col` is `Grow(1)`.
The header is sticky and only the body scrolls. Same builder as `list`.

```rust
use cascivo_tui::prelude::*;
use cascivo_tui::widgets::Col;

let n: Node<usize> = table(
    &["Name", "Qty"],
    vec![vec!["apple".into(), "3".into()]],
    &[Col::Grow(1), Col::Fixed(3)],
    0,
    |i| i,
)
.id("t");
assert_eq!(render_to_string(&n, 10, 2).unwrap(), "Name   Qty\napple  3");
```

### tabs

`tabs(titles: &[&str], active: usize, on_change: impl Fn(usize) -> M) -> Node<M>`. Left/Right move
and clamp; `1`-`9` jump. The app decides which body to show from `active`.

```rust
use cascivo_tui::prelude::*;

let n: Node<usize> = tabs(&["One", "Two"], 1, |i| i).id("tabs");
assert_eq!(render_to_string(&n, 12, 1).unwrap(), " One   Two");
```

### progress

`progress(ratio: f64, label: &str) -> Node<M>`: ratio clamped to 0..=1.

```rust
use cascivo_tui::prelude::*;

let n: Node = progress(0.5, "cpu");
assert_eq!(render_to_string(&n, 14, 1).unwrap(), "cpu 50% ███░░░");
```

### sparkline

`sparkline(data: &[u64]) -> Node<M>`: scaled to the largest value; shows the latest values when
too wide.

```rust
use cascivo_tui::prelude::*;

let n: Node = sparkline(&[0, 4, 8]);
assert_eq!(render_to_string(&n, 5, 1).unwrap(), "▁▄█");
```

### statusbar

`statusbar(left: impl Into<String>, right: impl Into<String>) -> Node<M>`: one row on the raised
surface; `left` truncates, `right` stays whole.

```rust
use cascivo_tui::prelude::*;

let n: Node = statusbar("ready", "q quit");
assert_eq!(n.children().len(), 2);
```

### Large and structured views (`cascivo_tui::widgets`)

These live in `cascivo_tui::widgets::*`, not the prelude. Selection, expanded sets and scroll
offsets are owned by the app, like `list`.

- `vlist(len, selected, |i| Msg, |i| vec![cell, ..])` and `vtable(&[headers], &[Col], len, selected,
|i| Msg, |i| cells)`: windowed; the row closure runs only for rows on screen, so 100k rows are
  cheap. Cells are `Cell` (`From<&str>`, `Run`, `Vec<Run>`). Keys: `j/k`, arrows, `PageUp/PageDown`,
  `Home/End`, Enter (`.on_activate`). The selection stays in view; pass `.scroll(&scroll)` to keep the window across frames.
  Mouse: a click selects (again: activates), `.on_context(|i, col, row| ..)` takes right clicks, the
  wheel scrolls the view by 3 without moving the selection.
- Row look, on `vlist`, `vtable` and `tree`: `.paint(|i, area, buf, cx, selected| ..)` draws each
  visible row yourself (`area` starts after the marker; the background is already the row style),
  `.row_height(2)` for multi-line rows, `.marker("▶ ")` (`""` for none; `vtable` has none by
  default), `.selection_class("bg-accent bold")` replaces the default selected look.
- `Scroll`: `.scroll_by(d)` moves the window and detaches it from the selection until the next key
  move (or `.follow_once()`); `.row_at(i)` is item `i`'s top-left screen cell (`None` off screen),
  to anchor a popup at a row.
- `tree(rows, selected, on_select, on_toggle)` with `TreeNode::flatten(&roots, &open_ids)`. `→`/`l`
  expands or enters, `←`/`h` collapses or goes to the parent, Enter toggles (or `.on_activate`).
  `TreeNode::secondary` is muted and cut first; `suffix` never cuts. Click selects (on `▸`/`▾`:
  toggles), wheel scrolls.
- `tree_data(data, selected, |act| Msg)`: a windowed tree over your own `TreeData` (`len()`,
  `row(i) -> TreeRowRef<'_>`), read only for the rows on screen; pass an `Rc` of your model. Rows:
  `TreeRowRef::new(label, depth, Branch::..)` plus `.lead("●", Role::Success)`,
  `.flag("!", Role::Warning)` after the label, `.glyphs("◆◇", Role::Muted)` right-aligned,
  `.count(12)`, `.suffix(..)`, `.secondary(..)`, `.header(true)` (bold). When short of room the
  secondary goes first, then glyphs, then the flag, then the label truncates; count and suffix
  stay. One callback gets `Act::Move(i)`, `Act::Fold(i)`, `Act::Activate(i)` (every Enter, so you
  decide what Enter on a header does) and `Act::Context { item, column, row }`.
- `hsplit(a, b, (1, 2))` / `vsplit(..)`: two panes in a weight ratio with a divider.
  `list_detail(vlist, detail).id("files")` pairs a list with its detail (`.stacked()`, `.weights(..)`).
- `scroll_view(child, content_height, offset, |o| Msg)`: crops a node drawn off-screen; keys
  `j/k`, `PageUp/PageDown`, `Home/End`. `scroll_view_following(child, height, offset, line, ..)`
  also keeps content row `line` (a cursor or search hit) in view.
- `diff(text)` (+ `diff_height`, `diff_kinds`): unified diff coloured by role (added `success`,
  removed `danger`, hunk `info`, meta muted).
- `statusline(left, vec![Seg::new("utf-8").priority(1), ..])`: right-aligned segments; the lowest
  priority drops first (ties: rightmost) while the left text keeps 12 cells. It paints
  `bg-surface2 px-1`; `statusline_class("", left, segs)` takes your own classes (empty = plain
  footer). `statusline_hints(vec![Hint::new("q", "quit"), ..], segs)` puts key hints on the left,
  fitted with `fit_hints` to the width the segments leave (`statusline_hints_class` for classes).
- `spinner(frame, label)` (+ `.ascii()`, `spinner_frame(elapsed_ms, fps)`): the app drives `frame`
  from `Cmd::tick`.
- `rich(vec![Run::new("a").fg(Role::Danger).bold(), "b".into()])`: mixed styles in one node;
  wraps (keeping indentation) unless `truncate`/`nowrap`.
- `hyperlink(url, label)` (OSC 8) and `clipboard_copy(text)` / `write_clipboard_copy(out, text)` / `clipboard_copy_truncated(text) -> (seq, cut)` (cuts on a char boundary under `OSC52_MAX`)
  (OSC 52) return escape strings. Write them to the terminal outside a frame; they do not live in
  buffer cells.

```rust
use cascivo_tui::prelude::*;
use cascivo_tui::widgets::{Run, Seg, rich, statusline, vlist};

let n: Node<usize> = col("h-full", vec![
    vlist(10_000, 3, |i| i, |i| vec![format!("row {i}").into()]).id("rows"),
    rich(vec![Run::new("+2 ").fg(Role::Success), Run::new("-1").fg(Role::Danger)]),
    statusline("ready", vec![Seg::new("utf-8"), Seg::new("Ln 3").priority(2)]),
]);
assert!(render_to_string(&n, 30, 5).is_ok());
```

### keyhints

`keyhints(keys: &Keymap<M>) -> Node<M>`: a hint line built from `Keymap::bind` labels, ending with
`tab focus`. `ambient` bindings are not listed. It fits the width at render time: hints are in
priority (bind) order and whole hints are dropped from the end until the line fits; hints marked
with `Keymap::pin` (e.g. `esc`) are never dropped, and only they are cut with `…` when even they do
not fit. `hint_bar(Vec<Hint>)` does the same for a list you build (no automatic `tab focus`);
`fit_hints(&[Hint], width)` returns the fitted string.

```rust
use cascivo_tui::prelude::*;

let km = Keymap::new().bind("q", "quit", 1).ambient("ctrl+c", 2);
let n: Node<i32> = keyhints(&km);
assert_eq!(render_to_string(&n, 40, 1).unwrap(), "q quit · tab focus");

let km = Keymap::new().bind("q", "quit", 1).bind("r", "reload", 2).bind("esc", "back", 3).pin("esc");
let n: Node<i32> = keyhints(&km);
assert_eq!(render_to_string(&n, 17, 1).unwrap(), "q quit · esc back");
```

### modal

`modal(title: &str, body: Node<M>, on_close: M) -> Node<M>`. Centered over the rest of the view.
While it is in the tree, focus and keys are trapped inside it, the app keymap is skipped, and Esc
emits `on_close`. The app owns visibility: include the node only while a flag is set. Make it the
last child of the root so it paints on top. Only the modal's own box is cleared, not the host.
Its width is its content's; widen it with `.class("w-9/10")` or `.class("w-120")`. Any node can be
placed with `.overlay(Placement::At(x, y))` (offset from the host's top-left, kept inside the
host) for a context menu at the pointer, besides `Placement::Center` and `Placement::BottomRight`.

```rust
use cascivo_tui::prelude::*;

let body: Node<&str> = col("", [text("Delete?").into(), button("Yes", "yes").id("yes")]);
let ui: Node<&str> = col("", [text("page").into(), modal("Confirm", body, "close")]);
let s = render_to_string(&ui, 20, 8).unwrap();
assert!(s.contains("Confirm") && s.contains("Delete?"));
assert!(ui.active_modal().unwrap().find("yes").is_some());
```

### toast, toasts

`toast(kind: Kind, msg: &str) -> Node<M>` is one bordered message; `toasts(items: &[(Kind, String)])`
is a bottom-right stack of the newest 3 (`MAX_TOASTS`). `Kind` is `Info`, `Success`, `Warning`
or `Danger`; each has a glyph (`i`, `✓`, `!`, `✗`) so it is not colour-only. The app owns
lifetimes: push to state on an event and schedule removal with `Cmd::tick(2000, Msg::Expire)`.
Place `toasts(..)` last among the root's children.

```rust
use cascivo_tui::prelude::*;

let items = [(Kind::Info, "one".to_string()), (Kind::Danger, "two".to_string())];
let ui: Node = col("", [text("page").into(), toasts(&items)]);
let s = render_to_string(&ui, 20, 8).unwrap();
assert!(s.contains("i one") && s.contains("✗ two"));
```

## Focus, keys, modal and toast behaviour

- **Focus ring.** Nodes with an `.id(..)` and a focusable widget (button, input, list, table, tabs)
  form the ring in tree order. Tab and Shift-Tab move through it. Focus shows as the `focus:`
  colours plus bold or reverse, never colour alone.
- **Key routing** (`keys::route`). A printable key (a char without Ctrl/Alt, Shift allowed) goes to
  the _text owner_ first; then any key goes to the focused widget, then to `App::keys` (a modal's
  own handler instead, under a modal), then to Tab/Shift-Tab focus movement; a non-printable key
  nobody took goes to a text owner that is not focused. An open modal confines focus to its body
  and skips `App::keys`. `ctrl+c` always quits.
- **Text owner.** A focused `input` owns typed text. To let a field you draw yourself take typing
  while a list keeps the focus (a filter above a list), mark it: `node.owns_text(|k| ..)`. Then
  `j`/`k`/letters and pastes go to it, arrows and Enter reach the list, and Backspace reaches the
  field because the list does not take it. The last owner in tree order wins; under a modal only
  owners inside it count. A custom widget opts in with `Widget::owns_text`.
- **Key sequences.** `bind("g g", "top", Msg::Top)` binds a chord sequence; `group("g", "goto")`
  names the prefix. After `g` the runtime shows a which-key popup of the next keys; Esc or a key
  that continues nothing cancels and is swallowed. Sequences live in `App::keys` only, so they are
  inert under a modal.
- **Keymap help.** `Cmd::ToggleHelp` opens a centered help panel: `App::help()` sections first
  (`HelpSection::new("Files").row("d", "delete").scope("files")`; a section scoped to a container
  that holds the focus moves to the top, innermost first), then `Keys` (the keymap), `Focus` and
  `General`. Esc or `?` closes it; other keys are ignored while open. `help_sections` and
  `keymap_help` build the same panel yourself.
- **Keymap.** `Keymap::new().bind("r", "restart", Msg::Restart)` shows `r restart` in `keyhints`;
  `.ambient("ctrl+k", Msg::Palette)` binds without a hint. Chords are `"q"`, `"ctrl+k"`, `"tab"`,
  `"shift+tab"`, `"esc"`, `"enter"`, `"f5"`, `"+"`. A chord that does not parse is skipped, and the
  runtime paints an error panel instead of panicking.
- **Errors at runtime.** A class error in the view, a bad chord or a message chain that overruns the
  depth limit paints a red error panel; keys then do nothing except `ctrl+c` and `q`, which quit.

## Mouse, paste, focus events and the cursor

Opt in with `RunOptions` (all off by default; switched off again on exit and on panic):

```rust,no_run
use cascivo_tui::prelude::*;
# struct Ui;
# impl App for Ui { type Msg = (); fn update(&mut self, _: ()) -> Cmd<()> { Cmd::none() }
#   fn view(&self) -> Node<()> { text("hi").into() } }
let opts = RunOptions { mouse: true, paste: true, focus_events: true, kitty_keyboard: true, ..Default::default() };
run_with(Ui, opts).unwrap();
```

- **Mouse.** Every render records a hit map (`LayoutOut::hits`): each visible node with an `.id`.
  An event goes to the topmost node under the pointer (`Widget::on_mouse`, then `Node::on_mouse`)
  and bubbles to the nearest ancestor with an id, then to `App::mouse(ev, hit)`. A left press on a
  focusable node focuses it; after a press, drags and the release go to the pressed node (capture);
  the wheel goes to the node under the pointer; `Runtime::hovered` names the hovered node; a right
  click is `Down(MouseButton::Right)`. Under a modal only its subtree is hit, and a click outside goes
  to the modal root's handler. `Mouse { kind, column, row, modifiers, area, item }` carries the receiving
  node's inner rect and, over a `list`/`table`/`vlist`/`vtable`/`tree` row, `item: Some(row)` (also
  while bubbling and in `App::mouse`, so a context menu knows its row; custom widgets record items
  with `cx.hit_item(rect, i)`, which adds a `Hit` with `item` set); `local()`, `is_click()`, `is_right_click()`, `wheel()` help. Built-ins: `button`
  click presses; `list`/`table` click selects (again: activates), wheel moves; `tabs` click selects;
  `input` click moves the cursor.
- **Paste.** With `paste: true` a paste arrives as one event: the text owner's (or focused widget's)
  `on_paste`, else typed into the text owner char by char (control chars dropped), else
  `App::paste`. It never triggers key bindings. `input` inserts it at the cursor.
- **Focus in/out.** `App::terminal_focus(gained) -> Cmd` and `Runtime::terminal_focused()`.
- **Kitty keyboard.** `kitty_keyboard: true` pushes disambiguated escape codes where supported.
- **Hardware cursor.** A widget calls `cx.set_cursor(x, y)` in `render` (only while focused); the
  frame shows the terminal cursor there, so IME popups follow the caret. `input` does this.
- **Outside messages.** `App::connect(waker)` runs once before `init`; `waker.send(msg)` from any
  thread runs `update`. Messages, task results and input that arrive together are drawn once.

## Themes

Twelve themes: `arcade`, `brutalist`, `corporate`, `cyberpunk`, `dark`, `flat`, `light`,
`midnight`, `minimal`, `pastel`, `terminal`, `warm`. `Theme::names()` lists them and
`Theme::by_name(name)` looks one up. The default is `terminal`. Choose one at start-up with
`RunOptions { theme: Some("midnight".into()), ..Default::default() }` passed to `run_with`, with
the `CASCIVO_THEME` environment variable, or at runtime by returning `Cmd::SetTheme(name)` from
`update`. An unknown name in `Cmd::SetTheme` paints the error panel, so typos are loud. The colour
depth follows the terminal (`NO_COLOR` and `COLORTERM`), and focus keeps a bold or reverse cue at
every depth.

To keep the terminal's own background, use `Theme::default().with_transparent_bg(true)`: `bg-bg`
(and the screen background) then paints nothing, while surfaces still paint. The setting, and
colours added with `with_custom`, survive `Cmd::SetTheme`, so `Cmd::SetTheme("light".into())`
switches to the light palette at runtime without losing them.

```rust
use cascivo_tui::prelude::*;

assert!(Theme::names().contains(&"midnight"));
assert!(Theme::by_name("midnight").is_some());
let next: Cmd<()> = Cmd::SetTheme("midnight".to_owned());
assert!(matches!(next, Cmd::SetTheme(_)));

let t = Theme::default().with_transparent_bg(true).with_custom(0, (160, 90, 220));
assert!(t.transparent_bg());
```

## Testing

`TestApp` runs your `App` headless on a fixed grid with a virtual clock. `press("ctrl+k")` sends a
chord, `type_text("abc")` types characters, `advance(ms)` moves time for `Cmd::tick`,
`resize(cols, rows)` resizes, `render()` returns the screen as text, `cell(x, y)` returns a
`CellView` (symbol, colours, theme roles, modifiers), `app()` reads state, `focused()` reads the
focus id, `is_quit()` checks for exit, and `.theme("dark")` selects a theme. For a single node use
`render_to_string(&node, cols, rows)`.

Input helpers: `click(x, y)`, `right_click`, `wheel(x, y, lines)`, `drag(from, to)`, `hover`,
`mouse(kind, x, y)`, `paste(text)`, `terminal_focus(gained)`; `cursor()` is the hardware cursor and
`runtime()` exposes the hit map, pending keys, hover and help state. The event-loop driver mirrors
`run`: `waker()` queues messages (as `App::connect` got), `events([..])` queues terminal events,
`pump()` applies everything queued (messages, events, task results, due ticks) and draws once,
`send(msg)` is send + pump, and `draws()` counts loop draws (inspection with `render`/`cell` does
not count).

```rust
use cascivo_tui::prelude::*;

#[derive(Clone)]
enum Msg {
    Inc,
    Quit,
}
struct Counter(i32);
impl App for Counter {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        match m {
            Msg::Inc => {
                self.0 += 1;
                Cmd::none()
            }
            Msg::Quit => Cmd::Quit,
        }
    }
    fn view(&self) -> Node<Msg> {
        col("", [text(format!("count: {}", self.0)).into()])
    }
    fn keys(&self) -> Keymap<Msg> {
        Keymap::new().bind("+", "add", Msg::Inc).bind("q", "quit", Msg::Quit)
    }
}

let mut t = TestApp::new(Counter(0), 20, 3);
t.press("+").press("+");
assert_eq!(t.render().unwrap(), "count: 2");
assert!(!t.is_quit());
t.press("q");
assert!(t.is_quit());
```

`assert_snapshot(name)` compares the screen with `tests/snapshots/<name>.txt` (in the crate
running the test). The file is written when it is missing or when `UPDATE_SNAPSHOTS=1` is set;
otherwise a mismatch panics with a `-expected` / `+actual` line diff. Commit the files and review
them like code.

```rust,ignore
let mut t = TestApp::new(Counter(0), 20, 3);
t.press("+").assert_snapshot("counter_one");
// UPDATE_SNAPSHOTS=1 cargo test   # rewrite after an intended change
```

`TestApp::press` panics on a chord that does not parse and `TestApp::theme` on an unknown theme
(the message lists the valid names); both are test-only APIs. The dashboard's own test is
`tests/example_smoke.rs`.

## Common errors

| Message                                                 | Cause and fix                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `unknown class "bg-primary": did you mean "bg-accent"?` | Not a cascivo class. Use the suggestion; aliases such as `primary`, `destructive`, `error`, `foreground`, `background` map to roles. |
| `out of range "gap-99": did you mean "gap-64"?`         | A number above the limit (0..=64, `grow-N` 0..=16, widths 0..=512).                                                                  |
| `variant not allowed "focus:p-1"`                       | `focus:`, `hover:`, `selected:` and `disabled:` take only colour and modifier tokens. Use `narrow:` for layout.                      |
| `invalid key "ctrl+"`                                   | A `Keymap` chord that does not parse. Use `ctrl+`, `alt+`, `shift+` plus one key or a name (`tab`, `esc`, `enter`, `f5`).            |
| red error panel at runtime                              | A class error, bad chord or message loop in the view. The panel names it. Fix and rerun; `q` or `ctrl+c` quits.                      |
| a widget never gets focus                               | It has no `.id(..)`.                                                                                                                 |
| a modal paints under the page                           | It is not the last child of the root.                                                                                                |
| `render_to_string` returns `Err(TuiError::Class(..))`   | A class string in the tree is invalid; the error carries the token and suggestion.                                                   |

## Suspend for a child program

`Cmd::suspend(|| { /* run $EDITOR, a pager, a shell */ })` leaves raw mode, the alternate screen,
mouse, paste, focus and keyboard-enhancement modes, pauses input, runs the closure on the loop
thread, then restores everything and redraws. The terminal is restored when the closure panics too.
`TestApp` runs the closure inline. `Cmd`, `Dispatch`, `Placement`, `Resolve`, `ColorDepth` and
`TuiError` are `#[non_exhaustive]`: add a `_ =>` arm to matches on them.

## Statusline, theme and text fields (#362)

**Statusline.** `Seg::pinned()` keeps a segment at any width (the left text truncates instead).
The `Statusline` builder adds what the plain functions do not take:

```rust
# use cascivo_tui::prelude::*;
# type Msg = ();
use cascivo_tui::widgets::{Seg, Statusline};
let bar: Node<Msg> = Statusline::new("main")          // or Statusline::hints(hints)
    .segs(vec![Seg::new("utf-8"), Seg::new("Ln 3").pinned()])
    .separator(" · ")                                   // between segments; default two spaces
    .max_segments(20)                                   // segments get at most 20 cells
    .class("bg-surface2 px-1")                          // the default
    .into();
```

Over the cap, segments drop in priority order as they do for width; pinned ones stay.

**Theme.** `Theme::with_custom_at_for("light", n, rgb, ansi256, ansi16)` gives a palette its own
256- and 16-colour fallback for `Role::Custom(n)`. Other palettes keep the `with_custom_at` values.

**Text fields.** `input` and `textarea` share these keys:

| Keys                                        | Action                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------- |
| Ctrl/Alt+Left/Right                         | word move                                                                       |
| Ctrl+W, Ctrl/Alt+Backspace, Ctrl/Alt+Delete | word delete                                                                     |
| Ctrl+U / Ctrl+K                             | kill to line start / end (`textarea`: Ctrl+K at a line end joins the next line) |
| Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z              | undo, redo (`input` gained these; `Cursor::clear_history`)                      |
| Shift + any move, Ctrl+A                    | select                                                                          |
| Ctrl+C, Ctrl+X, Ctrl+V                      | copy, cut, paste the field's own clipboard                                      |

Typing, paste, Backspace and Delete replace the selection in one undo step. Ctrl+C and Ctrl+X
with no selection return `None`, so an app's `ctrl+c` quit still works. `Cursor` and
`TextCursor` expose `selection()`, `select(anchor, caret)` and `clipboard()`.
`.on_copy(|text| Msg::Copied(text))` turns Ctrl+C into a message. The app can then pass the
text to the system clipboard with `write_clipboard_copy`.

`textarea` also has:

- `TextCursor::top()`, `rows()`, `height()`, `more_above()` and `more_below()` for "more" marks.
- A mouse wheel that scrolls the view and leaves the caret where it is. The next key or click
  scrolls back to the caret.
- `.word_wrap(true)` to break rows after spaces. A word wider than the field still breaks.
- `byte_counter_by(value, max, measure)`, which takes the measure closure and runs it once, at
  render time. To share one closure with `max_by`, put it in an `Rc`.

**Own event loop.** A host that does not use `Runtime` can still drive a widget:

1. `layout::render` returns a `LayoutOut`. Show the caret at `out.cursor` with
   `Frame::set_cursor_position`, or hide it when it is `None`.
2. For a paste, call `root.path(focused_id).last()?.on_paste(text)`.
3. For mouse input, call `events::hit_test(&out.hits, col, row)`, build
   `Mouse::new(kind, col, row, hit.inner)` and call `handle_mouse` on `root.path(&hit.id)`'s last
   node. On `None`, try its ancestors.

`tests/own_loop_362.rs` is a working example.

## Embedding list widgets (#362)

`VList` (from `vlist` / `vtable`) and `Tree` (from `tree` / `tree_data`) implement `Widget`
themselves. Keep one in your own widget and forward `render`, `on_key` and `on_mouse` to it;
row hits then belong to your node. Copy `cx` and set `state.focused` to drive the focus look.

```rust
# use cascivo_tui::prelude::*;
# use cascivo_tui::widgets::{Act, Tree, TreeRow, tree_data};
# use ratatui::{buffer::Buffer, crossterm::event::KeyEvent, layout::Rect};
# use std::cell::RefCell;
# type Msg = Act;
struct Files(Tree<Msg>);
impl Widget<Msg> for Files {
    fn render(&self, area: Rect, buf: &mut Buffer, cx: &RenderCx<'_>) {
        let rows = RefCell::new(Vec::new());
        self.0.render(area, buf, &cx.with_item_sink(&rows)); // per-row hits come to you
        for (r, i) in rows.into_inner() {
            cx.hit_item(r, i); // forward the ones you keep
        }
    }
    fn focusable(&self) -> bool { true }
    fn on_key(&self, k: &KeyEvent) -> Option<Msg> { self.0.on_key(k) }
    fn on_mouse(&self, m: &Mouse) -> Option<Msg> { self.0.on_mouse(m) }
}
let n: Node<Msg> = Node::leaf("", Files(tree_data(Vec::<TreeRow>::new(), 0, |a| a))).id("files");
# let _ = n;
```

- `RenderCx::with_item_sink(&RefCell<Vec<(Rect, usize)>>)`: a context whose `hit_item` calls
  go to your vector. A plain `render` returns the hits in `LayoutOut::hits` (`Hit::item` set).
- `Scroll::window(body, row_h, len, selected) -> Range<usize>`: the rows to draw this frame,
  with the same offset, detach (`scroll_by`) and `row_at` as the widgets. `Scroll::set_view`
  and `Scroll::follow` are public too.
- `.nav_keys(NavKeys)` on `VList` and `Tree`: `NavKeys::arrows_only()` frees `j`/`k` (and
  `h`/`l` in a tree) for a list under a text field; `.jump(true)` adds `g`/`G`; in a tree
  `.page(true)` adds `PageUp`/`PageDown` and `.space_fold(true)` folds on `Space`.
  `NavKeys::all()` turns every key on. The default keeps the old keys.
- `.selection_classes(focused, unfocused)` on `VList` and `Tree`: one selection class while
  focused, another while not.
- `Tree::directed_fold(true)` emits `Act::Expand(i)` / `Act::Collapse(i)` instead of
  `Act::Fold(i)`, for owners that keep the fold state. A `tree`'s `on_toggle` gets both.
- `TreeRowRef`: `.label_role(Role)`, `.alert(n, Role)` (drawn before `count`),
  `.glyph_cells(&[(&str, Role)])` (one colour per cell; replaces `glyphs`), and
  `.min_label(n)`: count, then alert, then suffix give way before the label is cut below `n`
  cells. `.keep_suffix(true)` keeps a short `a/b` suffix.

## Own loops, pre-routing hooks and loop control

For apps that embed a terminal emulator, keep their own text field or chord engine, or run their
own event loop. Everything here is opt-in; defaults keep the behaviour above.

```rust,no_run
use std::time::Duration;
use cascivo_tui::prelude::*;
use cascivo_tui::term::{DrawHook, DrawPhase};
use ratatui::crossterm::event::{KeyEvent, MouseEvent};

#[derive(Clone)]
enum Msg { Pty(KeyEvent), Mouse(MouseEvent), Copy(String) }
struct Ui { pty_focused: bool }
impl App for Ui {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        match m {
            // OSC 52: written after this frame, in order with drawing.
            Msg::Copy(b64) => Cmd::emit(format!("\x1b]52;c;{b64}\x07")),
            _ => Cmd::none(),
        }
    }
    fn view(&self) -> Node<Msg> { text("pty").into() }
    // Before widgets and keymaps (not under a modal; ctrl+c still quits).
    fn intercept_key(&self, k: &KeyEvent, _focused: Option<&str>) -> Option<Msg> {
        self.pty_focused.then(|| Msg::Pty(*k))
    }
    // The full event before node handlers; `hit` is the target id.
    fn raw_mouse(&self, ev: &MouseEvent, hit: Option<&str>) -> Option<Msg> {
        (hit == Some("pty")).then(|| Msg::Mouse(*ev))
    }
}

let opts = RunOptions {
    mouse: true,
    hover: Some(false),                        // no motion reports; Cmd::MouseMotion(bool) switches
    sync_updates: true,                        // DEC 2026 around each frame
    min_frame: Some(Duration::from_millis(16)), // coalesce bursts into one draw per 16 ms
    panic_hook: Some(|t| t.replace("secret", "***")),
    draw_hook: Some(DrawHook::new(|p| if let DrawPhase::End(d) = p { let _ = d; })),
    kitty_keyboard: true,                      // queried (CSI ? u); Runtime::kitty() has the answer
    ..Default::default()
};
run_with(Ui { pty_focused: true }, opts).unwrap();
```

- **Terminal hand-over from your own loop.** `suspend_terminal(&opts, || child())` leaves raw mode,
  the alternate screen and the modes `opts` enabled (and resets the cursor shape), runs the closure,
  restores them (also on panic) and returns its value. Inside `run` use `Cmd::Suspend`, which pauses
  the input thread first. `kitty_keyboard_supported()` runs the kitty query for your own loop.
- **Click count.** `Mouse::clicks` is 1, 2 or 3 for presses on the same node and item within
  `events::CLICK_INTERVAL` (500 ms); the drags and release repeat it, moves and wheel are 0.
  `m.is_double_click()`.
- **Key engine.** `keys::route` is a stable embedding API (its layer order is semver). Override
  `App::resolve_key(key, route)` for your own chord matching and call `route` for the rest;
  returning `Dispatch::Prefix` keeps the chord pending.
- **Cursor shape.** `cx.set_cursor_shape(CursorShape::Bar, blink)` in `render` (last request wins;
  `LayoutOut::cursor_shape`, `Runtime::cursor_shape()`); the loop writes DECSCUSR when it changes and
  restores the user's shape on exit, on suspend and on panic.
- **Stats.** `Runtime::stats()` → `LoopStats { draws, last_draw, max_draw, total_draw, wakes, events,
last_latency, max_latency }` (wall clock; assert on counts in tests). `Runtime::set_draw_hook`.
- **Testing.** `TestApp::keyboard(KeyEncoding::Legacy)` delivers keys as a legacy terminal sends them
  (`ctrl+i` → Tab, `ctrl+m` → Enter, Shift dropped from `ctrl+<letter>`), `KeyEncoding::Kitty` as
  written (and `runtime().kitty()` is true); `t.key_event(ev)` feeds a raw event (release, repeat).
  `t.take_emitted()` returns `Cmd::Emit` bytes. `t.snapshot(&RoleLayers)` adds per-row style runs
  (`fg=`/`bg=` roles) under the text; `t.assert_snapshot_as("name", &fmt)` writes
  `name.<fmt.extension()>`. Any `Fn(&Buffer, &Theme) -> String` is a `SnapshotFormat`.

## Statusline gaps, group caps and text-field driving (#366)

**Statusline.** `Seg::gap_before(gap)` draws `gap` before that segment instead of the separator
(not when it is the first segment shown). `Seg::group(name)` with `Statusline::max_group(name,
cells)` caps one group of segments; over the cap, only that group drops segments, in priority
order. Pinned segments stay.

```rust
# use cascivo_tui::prelude::*;
use cascivo_tui::widgets::{Seg, Statusline};
let bar: Node = Statusline::new("")
    .segs(vec![
        Seg::new("5h 62%"),
        Seg::new("menu").gap_before("  ").group("keys"),
        Seg::new("quit").group("keys"),
    ])
    .separator(" · ")
    .max_group("keys", 20)
    .class("")
    .into();
assert_eq!(render_to_string(&bar, 21, 1).unwrap(), "  5h 62%  menu · quit");
```

**Textarea.**

- `.caret_cell(true)` keeps the last column of each wrapped row free. Then the caret has a cell
  at the end of a row that the text fills. Without it, `word_wrap` can put the caret before a
  hanging space, past the edge.
- `.submit_key(chord)` replaces Ctrl-Enter and Alt-Enter as the `on_submit` key. Call it again
  to add more chords. With `Chord::parse("enter")`, Enter submits and Shift-Enter inserts a
  newline.

```rust
# use cascivo_tui::prelude::*;
use cascivo_tui::widgets::textarea;
let n: Node<String> = textarea("hi", "", |s| s)
    .on_submit("send".into())
    .submit_key(Chord::parse("ctrl+s").unwrap())
    .word_wrap(true)
    .caret_cell(true)
    .into();
let ctrl_s = Chord::parse("ctrl+s").unwrap().to_key_event();
assert_eq!(n.on_key(&ctrl_s), Some("send".into()));
```

**Own loop, one node.** If you draw a text node into a rect yourself, you do not need the hit
map:

- `node.cursor_at(rect)` gives the caret cell when the node is drawn focused into `rect`.
- `node.handle_mouse_in(mouse, rect)` sets `Mouse::area` to `node.inner_area(rect)` (inside the
  border and padding) and routes the event.
- `node.on_paste(text)` routes a paste.

```rust
# use cascivo_tui::prelude::*;
use cascivo_tui::widgets::textarea;
use ratatui::layout::Rect;
let n: Node<String> = textarea("ab", "", |s| s).class("border").into();
let rect = Rect::new(0, 0, 10, 3);
assert_eq!(n.cursor_at(rect), Some((3, 1)));
assert_eq!(n.on_paste("c"), Some("abc".into()));
```

## Own widget trees, click counts, cursor shape, suspend hooks and snapshots (#366)

`Runtime` drives a kit `App` and its `Node` tree. An app with its own widget tree implements
`driver::Surface` instead and gets the same loop from `driver::Driver` (pure, clock-injected) or
`driver::run(surface, opts)` (full screen): `Cmd` handling (ticks, tasks, `Cmd::Emit`, suspends,
themes, focus moves, `MAX_CHAIN`), hover and mouse capture, click counts, focus on a left press and
on `Tab`/`BackTab`, `LoopStats`, the draw hook, pacing (`min_frame`, `sync_updates`) and the cursor
shape. `Runtime` runs on the same core, so both behave alike.

```rust
# use cascivo_tui::prelude::*;
use cascivo_tui::driver::{DrawCx, Driver, EventCx, Painted, Surface};
use cascivo_tui::events::Hit;
use ratatui::buffer::Buffer;
use ratatui::crossterm::event::{Event, KeyCode};
use ratatui::layout::Rect;
use ratatui::style::Style;
use std::time::Duration;

struct Rows { picked: Option<usize> }
enum Msg { Pick(usize), Copy }

impl Surface for Rows {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        match m {
            Msg::Pick(i) => { self.picked = Some(i); Cmd::none() }
            Msg::Copy => Cmd::emit(b"\x1b]52;c;aGk=\x07".to_vec()), // written after the frame
        }
    }
    // Paint however you like; report the hit map, the focus ring and the cursor.
    fn render(&mut self, area: Rect, buf: &mut Buffer, cx: &DrawCx<'_>) -> Painted {
        let mut p = Painted::default();
        for i in 0..area.height {
            let id = format!("row{i}");
            let mark = if cx.focused == Some(id.as_str()) { ">" } else { " " };
            buf.set_string(area.x, area.y + i, format!("{mark}row {i}"), Style::new());
            let r = Rect::new(area.x, area.y + i, area.width, 1);
            p.hits.push(Hit { id: id.clone(), area: r, inner: r, item: Some(i.into()) });
            p.focus.push(id);
        }
        p
    }
    // `cx.mouse` carries the target's inner area, the item and the click count.
    fn event(&mut self, ev: &Event, cx: &EventCx<'_>) -> Option<Msg> {
        match ev {
            Event::Key(k) if k.code == KeyCode::Char('y') => Some(Msg::Copy),
            Event::Mouse(_) => cx.mouse.filter(|m| m.is_double_click())?.item.map(Msg::Pick),
            _ => None, // unhandled Tab / BackTab move focus over the ring
        }
    }
}

let mut d = Driver::new(Rows { picked: None }, Theme::default(), 10, 3);
d.start(Duration::ZERO);
let mut buf = Buffer::empty(Rect::new(0, 0, 10, 3));
d.draw(buf.area, &mut buf);
assert_eq!(d.focused(), Some("row0"));
assert_eq!(d.hit_at(0, 2).map(|h| h.id.as_str()), Some("row2"));
// Full screen instead: cascivo_tui::driver::run(Rows { picked: None }, RunOptions::default())
```

- **Click counting outside a runtime.** `events::ClickCounter<T>` counts presses on the same
  button and target `T` (any `PartialEq`: an id, `(id, row)`) within `CLICK_INTERVAL`
  (`with_interval(d)` to change it): `c.count(kind, target, now)` → 1–3 for a press, the press's
  count for its drags and release, 0 otherwise; `c.last()`, `c.reset()`.
- **Cursor shape from your own loop.** `term::set_cursor_shape(&mut out, CursorShape::Bar, blink)`
  writes DECSCUSR and flushes; `term::reset_cursor_shape(&mut out)` restores the user's shape (on
  exit, before a child runs).
- **Suspend hooks.** `suspend_terminal_with(&opts, hooks, || child())` with
  `SuspendHooks::new().before(|| reader.pause()).after(|| reader.resume()).hide_cursor(true)`:
  `before` runs before the terminal is left (stop your own input thread so it does not steal the
  child's input), `after` once it is back, also when the child panicked; `hide_cursor(true)` hides
  the cursor again on re-entry.
- **Snapshots of any buffer.** `testing::plain_text(&buf)` and `testing::role_layers(&buf, &theme)`
  are the `PlainText` and `RoleLayers` formats as functions;
  `testing::assert_buffer_snapshot("name", &buf, &theme, &RoleLayers)` compares with
  `tests/snapshots/name.<ext>` exactly like `TestApp::assert_snapshot_as` (`UPDATE_SNAPSHOTS=1`
  rewrites).

```rust
# use cascivo_tui::prelude::*;
use cascivo_tui::events::ClickCounter;
use cascivo_tui::term::{CursorShape, reset_cursor_shape, set_cursor_shape};
use cascivo_tui::testing::{plain_text, role_layers};
use cascivo_tui::{SuspendHooks, suspend_terminal_with};
use ratatui::{buffer::Buffer, layout::Rect};
use ratatui::crossterm::event::{MouseButton, MouseEventKind};
use std::time::Duration;

let down = MouseEventKind::Down(MouseButton::Left);
let mut clicks = ClickCounter::new();
clicks.count(down, ("list", 3), Duration::ZERO);
assert_eq!(clicks.count(down, ("list", 3), Duration::from_millis(120)), 2);

let mut out = Vec::new();
set_cursor_shape(&mut out, CursorShape::Bar, true).unwrap();
reset_cursor_shape(&mut out).unwrap();

let mut buf = Buffer::empty(Rect::new(0, 0, 8, 1));
buf.set_string(0, 0, "ready", ratatui::style::Style::new());
assert_eq!(plain_text(&buf), "ready");
assert!(role_layers(&buf, &Theme::default()).starts_with("ready\n--- styles"));

fn shell_out(opts: &RunOptions) {
    let hooks = SuspendHooks::new().before(|| { /* pause reader */ }).hide_cursor(true);
    suspend_terminal_with(opts, hooks, || { /* run $EDITOR */ });
}
# let _ = shell_out;
```

## Lists and trees for own loops (#366)

For an app that owns its loop, selection and widgets, and drives `VList` / `Tree` from outside.

- **Deferred scroll.** `Scroll::scroll_by_deferred(d)` queues a move (negative is up) and detaches
  the window; the next render applies it clamped to that frame's length, so a wheel burst while the
  content grows or shrinks lands right. `offset()` keeps the last rendered value, `pending()` is the
  queued delta, `detach()` freezes the window without moving it (until `follow_once`).
- **Nav keys without a widget.** `NavKeys::apply(&key, selected, len, page) -> Option<usize>` gives
  the index a key moves to in a flat collection (`None`: not handled, or `len` is 0). Same keys as a
  `vlist`; `Enter` is yours.
- **Monochrome selection.** `VList::selection_mono(class)` / `Tree::selection_mono(class)`: the class
  used only at `ColorDepth::None` (e.g. `NO_COLOR`), whatever the focus (`"reverse"`).
- **Tree look.** `.indent(cells)` (default 2, `0` flattens), `.fold_column(FoldColumn::Always | Auto |
Never)` (`Auto` draws the `▸`/`▾` column only when some row can fold), `.paint_row(|i, area, buf, cx,
selected| ..)` (the painter owns the whole row; a click no longer folds).
- **Right-hand columns.** Override `TreeData::columns(i) -> Vec<TreeCol>`; they replace `alert`,
  `count`, `suffix` and glyphs. `TreeCol::new(text)` / `TreeCol::muted(text)` with `.role`, `.gap`,
  `.drop_order` (lowest drops first, ties rightmost) and `.keep(true)` (never drops; the label
  truncates instead).
- **Tree keys without a tree.** `tree_key(&key, &data, selected, page) -> Option<Act>`;
  `tree_key_with(.., keys: NavKeys, directed: bool)` picks the optional keys and `Expand` / `Collapse`.
  `Tree::page_size(n)` sets the `PageUp`/`PageDown` step.

```rust
# use cascivo_tui::prelude::*;
# use cascivo_tui::widgets::{NavKeys, Scroll};
# use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
let k = |c| KeyEvent::new(c, KeyModifiers::NONE);
let nav = NavKeys::default().page(true);
assert_eq!(nav.apply(&k(KeyCode::Down), 3, 10, 4), Some(4));
assert_eq!(nav.apply(&k(KeyCode::PageDown), 8, 10, 4), Some(9));

let s = Scroll::default();
s.scroll_by_deferred(5);
s.scroll_by_deferred(2);
assert_eq!((s.offset(), s.pending()), (0, 7));
assert_eq!(s.follow(0, 100, 10), 7); // applied at the next render
```

```rust
# use cascivo_tui::prelude::*;
# use cascivo_tui::widgets::{Act, Branch, TreeCol, TreeData, TreeRowRef, tree_data};
struct Inbox;
impl TreeData for Inbox {
    fn len(&self) -> usize { 1 }
    fn row(&self, _: usize) -> TreeRowRef<'_> { TreeRowRef::new("inbox", 0, Branch::Leaf) }
    fn columns(&self, _: usize) -> Vec<TreeCol> {
        vec![TreeCol::new("▲").role(Role::Danger).drop_order(1), TreeCol::muted("2/9").keep(true)]
    }
}
let n: Node<Act> = tree_data(Inbox, 0, |a| a).marker("").id("t");
assert_eq!(render_to_string(&n, 14, 1).unwrap(), "  inbox  ▲ 2/9");
assert_eq!(render_to_string(&n, 10, 1).unwrap(), "  inb… 2/9");
```

## Loop driver: ctrl+c, fixed viewport, frame probe, hand-over results, early waker (#370)

All opt-in; `RunOptions::default()` keeps the old loop.

- `RunOptions::pass_ctrl_c` (or `Driver::set_pass_ctrl_c` / `Runtime::set_pass_ctrl_c`): a
  `Surface` sees `ctrl+c` in `event` and the loop quits only when `event` returns `None`; an `App`
  gets it through its keymap and quits only when nothing handles it. An error panel still quits.
- `RunOptions::fixed_viewport`: a fixed viewport sized at start and from each `Event::Resize`, so a
  frame does not query the terminal size.
- `RunOptions::frame_hook: Some(FrameHook::new(|s| ..))`: called after each flush with
  `FrameStats { render, flush, latency }` (`latency` is input → flush, `None` for frames no input
  started). Own loops call `Driver::frame_done(began, flushed)` / `Runtime::frame_done`.
- `Cmd::suspend_map(f, map)`: runs `f` with the terminal handed over, then sends `map(result)` to
  `update`. Own loops take both kinds, in order, with `take_handovers()` (`Handover::run` returns
  the message); `take_suspends()` still returns the plain ones.
- `inbox()` makes a `(Waker, Inbox)` pair before the loop; `run_with_inbox(app, opts, pair)` and
  `driver::run_with_inbox(surface, opts, pair)` drain it. Early messages run after `init`.
- `ClickCounter::count_at(kind, target, Instant)`: `count` on an `Instant` clock.

```rust
use cascivo_tui::prelude::*;
use cascivo_tui::term::{FrameHook, FrameStats};
use std::sync::{Arc, Mutex};

let samples: Arc<Mutex<Vec<FrameStats>>> = Arc::default();
let s = Arc::clone(&samples);
let opts = RunOptions {
    pass_ctrl_c: true,
    fixed_viewport: true,
    frame_hook: Some(FrameHook::new(move |f| s.lock().unwrap().push(f))),
    ..Default::default()
};
assert!(opts.pass_ctrl_c);

// Background work can start before the first frame.
let (waker, _inbox) = cascivo_tui::inbox::<String>();
std::thread::spawn(move || { waker.send("indexed".into()); });

// An editor's exit status comes back as a message.
let c: Cmd<String> = Cmd::suspend_map(|| 0_i32, |code| format!("editor exited {code}"));
assert!(matches!(c, Cmd::SuspendMap(_)));
```

## Row state, shrinking columns and snapshot layouts (#370)

- **Selected-row look.** `Tree::plain_selection(true)` draws the selected row without role colours
  (lead, label role, flag, glyphs, columns, muted text, fold column), so text over the selection
  background stays legible in every theme. For a finer choice override
  `TreeData::row_selected(i, selected) -> TreeRowRef` (default: `row(i)`); the tree calls it for
  every row it draws.
- **Partial column drop.** `TreeCol::shrink_to(n)` lets a column lose its last cells one at a time
  (grapheme-safe, no ellipsis) down to `n`, at its `drop_order` turn; below `n` it drops whole unless
  `.keep(true)` holds it at `n`. One role per column: for a role per glyph, use one `TreeCol` per glyph
  with `.gap(0)` after the first, the same `drop_order` and `.keep(true)` on the first `n` (ties drop
  the rightmost first).
- **Fold column role.** `Tree::fold_role(Role::Muted)` colours the `▸`/`▾` glyph and a leaf's blank
  fold cells; default is the row style.
- **`FoldColumn::Auto` in `O(1)`.** It asks `TreeData::has_branches()`. The default scans until it
  finds a branch (`O(len)` for a leaf-only list); a large source should answer from what it knows.
- **Nav keys on an empty list.** `NavKeys::apply` returns `None` when `len == 0`. `NavKeys::handles(&key)`
  asks the same question without a length: `nav.apply(&key, sel, len, page).or((len == 0 &&
nav.handles(&key)).then_some(0))` treats a nav key on an empty list as "select row 0".
- **Own snapshot layout.** `testing::assert_buffer_snapshot_at(path, &buf, &theme, &fmt)` compares
  with the file at `path` as given (no extension added; missing directories are created).
  `PlainText::keep_blank_rows()` keeps blank trailing rows (one line per buffer row; row ends still
  trimmed), and the file comparison then ignores only one editor newline.

```rust
# use cascivo_tui::prelude::*;
# use cascivo_tui::widgets::{Act, Branch, FoldColumn, TreeCol, TreeData, TreeRowRef, tree_data};
struct Ci;
impl TreeData for Ci {
    fn len(&self) -> usize { 1 }
    fn row(&self, _: usize) -> TreeRowRef<'_> { TreeRowRef::new("deploy", 0, Branch::Leaf) }
    fn columns(&self, _: usize) -> Vec<TreeCol> {
        vec![TreeCol::new("✓✓✗✓").role(Role::Success).shrink_to(2).keep(true)]
    }
    fn has_branches(&self) -> bool { false } // a flat list: no scan
}
let n: Node<Act> = tree_data(Ci, 0, |a| a)
    .marker("")
    .fold_column(FoldColumn::Auto)
    .fold_role(Role::Muted)
    .plain_selection(true)
    .id("t");
assert_eq!(render_to_string(&n, 11, 1).unwrap(), "deploy ✓✓✗✓");
assert_eq!(render_to_string(&n, 9, 1).unwrap(), "deploy ✓✓");
assert_eq!(render_to_string(&n, 7, 1).unwrap(), "dep… ✓✓"); // label truncates, glyphs held at 2
```

```rust
# use cascivo_tui::prelude::*;
# use cascivo_tui::testing::{PlainText, SnapshotFormat};
# use cascivo_tui::widgets::NavKeys;
# use ratatui::{buffer::Buffer, layout::Rect};
# use ratatui::crossterm::event::{KeyCode, KeyEvent, KeyModifiers};
let nav = NavKeys::default();
let down = KeyEvent::new(KeyCode::Down, KeyModifiers::NONE);
let (sel, len) = (0, 0);
assert_eq!(nav.apply(&down, sel, len, 1).or((len == 0 && nav.handles(&down)).then_some(0)), Some(0));

let mut b = Buffer::empty(Rect::new(0, 0, 4, 3));
b.set_string(0, 0, "hi", ratatui::style::Style::new());
assert_eq!(PlainText::keep_blank_rows().format(&b, &Theme::default()), "hi\n\n");
// In a test: testing::assert_buffer_snapshot_at("tests/golden/home.screen", &b, &theme, &fmt);
```

## Statusline and text fields (#370)

`Statusline::lead_gap(n)` sets the cells between the left text and the first right segment (default 2). `Statusline::hint_separator(sep)` replaces `·` between left hints; `fit_hints_sep(hints, width, sep)` is `fit_hints` with your separator. `TextCursor::row_starts()` gives the `char` offset where each displayed row started in the last render, for hit-testing your own marks. A `textarea` submit chord (`submit_key`, or the default Ctrl/Alt-Enter) ignores key repeats, so a held send key submits once.

```rust
# use cascivo_tui::keys::Hint;
# use cascivo_tui::prelude::*;
# use cascivo_tui::widgets::{Seg, Statusline, TextCursor, textarea};
let n: Node = Statusline::hints(vec![Hint::new("q", "quit"), Hint::new("esc", "back")])
    .hint_separator("  ")
    .segs(vec![Seg::new("Ln 3")])
    .lead_gap(1)
    .class("")
    .into();
assert_eq!(render_to_string(&n, 21, 1).unwrap(), "q quit  esc back Ln 3");
let c = TextCursor::default();
let t: Node<String> = textarea("abcdefg", "", |s| s).cursor(&c).class("h-3").id("t");
render_to_string(&t, 3, 3).unwrap();
assert_eq!(c.row_starts(), vec![0, 3, 6]);
```

## Loop driver: idle poll interval and buffered frames (#373)

- `RunOptions::input_poll: Option<Duration>`: how long the input thread blocks in one poll before
  it checks for stop or pause. `None` keeps 50 ms (20 wake-ups a second while idle); the floor is
  1 ms. A longer interval saves idle CPU but delays a `Cmd::Suspend` (the reader parks first) and
  the reader's exit by up to one interval. crossterm has no portable wake for a blocked read, so
  the reader still polls.
- Frames are buffered: `run` / `driver::run` write through a buffer that is flushed once per frame,
  after the synchronized-update end marker (`sync_updates`), so a frame is one `write`. Mode
  switches, `Cmd::Emit` bytes, suspend and restore flush at once. Nothing to switch on.

```rust
use std::time::Duration;
use cascivo_tui::RunOptions;
let opts = RunOptions {
    input_poll: Some(Duration::from_millis(500)),
    sync_updates: true,
    ..Default::default()
};
assert_eq!(opts.input_poll, Some(Duration::from_millis(500)));
```

## Snapshot strictness and textarea edit API (#373)

`assert_buffer_snapshot_at` (and `assert_snapshot*`) now match a screen that ends in `\n` (`PlainText::keep_blank_rows`) against the file it wrote. `UPDATE_SNAPSHOTS` rewrites on any non-empty value except `0` (`1`, `true`). `SNAPSHOTS_STRICT` (same rule) makes a missing file panic instead of being written; set it on CI. `TextCursor::replace(text, range, with)` edits the text from outside as one undo step and returns the new text. `TextArea::submit_key_fn(|key| ..)` takes a run-time submit test (combines with `submit_key`). `TextArea::tab_width(Option<usize>)` sets what a pasted tab becomes (default `Some(4)`; `None` keeps the tab).

```rust
# use cascivo_tui::prelude::*;
# use cascivo_tui::widgets::{TextCursor, textarea};
# use ratatui::crossterm::event::KeyCode;
let c = TextCursor::default();
let text = c.replace("a [ ] b", 2..5, "[x]");
assert_eq!(text, "a [x] b");
let n: Node<String> = textarea(&text, "", |s| s)
    .cursor(&c)
    .on_submit("send".into())
    .submit_key_fn(|k| k.code == KeyCode::F(5))
    .tab_width(None)
    .id("t");
assert_eq!(n.on_paste("a\tb"), Some("a [x]a\tb b".into()));
```
