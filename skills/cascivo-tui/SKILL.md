---
name: cascivo-tui
description: Build a terminal UI (dashboard, form, list/table browser) in Rust with the `cascivo-tui` crate, a ratatui toolkit that styles nodes with cascivo class strings and the twelve cascivo themes. Use when the user wants a TUI or terminal app in Rust that matches cascivo's look, and verify it headless with TestApp.
---

# cascivo-tui

State, a pure `view`, `update` for messages. Style with class strings, check with `TestApp`.

## Steps

1. Read the guide `docs/USING-CASCIVO-TUI.md` (class table, every widget signature).
   Reference app: `crates/cascivo-tui/examples/dashboard.rs` + `examples/support/mod.rs`
   (tabs, table, list, modal, toasts, themes). Copy its shape.
2. `cargo add cascivo-tui` (MSRV Rust 1.88). Write one `Msg` enum, an app struct, `impl App`.
3. Prove it headless with `TestApp` (below) before running it for real.
4. Run: `run(app)` or `run_with(app, RunOptions { theme: Some("midnight".into()), ..Default::default() })`.

## Example

```rust
use cascivo_tui::prelude::*;

#[derive(Clone)]
enum Msg { Tab(usize), Row(usize), Ask, Close, Quit }

#[derive(Default)]
struct Ui { tab: usize, row: usize, confirm: bool }

impl App for Ui {
    type Msg = Msg;
    fn update(&mut self, m: Msg) -> Cmd<Msg> {
        match m {
            Msg::Tab(i) => self.tab = i,
            Msg::Row(i) => self.row = i,
            Msg::Ask => self.confirm = true,
            Msg::Close => self.confirm = false,
            Msg::Quit => return Cmd::Quit,
        }
        Cmd::None
    }
    fn view(&self) -> Node<Msg> {
        let rows = vec![vec!["api".into(), "up".into()], vec!["db".into(), "down".into()]];
        let body = table(&["Service", "State"], rows, &[Col::Grow(1), Col::Fixed(6)], self.row, Msg::Row).id("svc");
        let mut kids = vec![
            tabs(&["Overview", "Services"], self.tab, Msg::Tab).id("tabs"),
            col("grow p-1", [card("Services", "grow", [body])]),
            statusbar("prod", "2 services"),
            keyhints(&self.keys()),
        ];
        if self.confirm {
            let b = col("", [text("Restart?").into(), button("Yes", Msg::Close).id("yes")]);
            kids.push(modal("Confirm", b, Msg::Close)); // overlays last
        }
        col("", kids)
    }
    fn keys(&self) -> Keymap<Msg> {
        Keymap::new().bind("r", "restart", Msg::Ask).bind("q", "quit", Msg::Quit)
    }
}
```

## Class cheatsheet

Space-separated tokens, last wins, unknown tokens are errors. `N` = 0..=64.

- Layout: `gap-N p-N px-N py-N pt-N pr-N pb-N pl-N w-N h-N w-full h-full w-1/2 h-1/3 min-w-N max-h-N grow grow-N shrink-0 hidden`
- Align: `justify-start|center|end|between|around|evenly`, `items-start|center|end|stretch`
- Border: `border border-none border-t|r|b|l|x|y rounded border-double|thick|plain border-<role>`
- Colour: `text-<role>` `bg-<role>` (roles: bg surface surface2 border border_strong fg muted accent accent_fg success warning danger info focus selection; `bg-` takes bg surface surface2 accent selection success warning danger info)
- Text: `bold italic underline strike dim reverse text-left|center|right truncate wrap nowrap scroll-y clip`
- Variants: `focus: hover: selected: disabled:` (colour/modifier only), `narrow:` (under 80 cols)
- `row`/`col` are builders, not classes. Roles are snake_case: `text-accent_fg`.

## Widget cheatsheet

- `col(class, [..])` `row(class, [..])` `spacer()` `text(s).bold().muted().class(..)` (then `.into()`)
- `heading(s)` `card(title, class, [..])` `statusbar(left, right)` `keyhints(&keymap)`
- `button(label, msg).id(..)` `input(value, placeholder, |s| Msg::Name(s)).on_submit(msg).cursor(&c).id(..)` (no built-in padding; add `.class("px-1")`)
- Text and choice, in `cascivo_tui::widgets`: `textarea(value, placeholder, |s| Msg).cursor(&TextCursor).class("h-6").on_submit(msg).id(..)` (multi-line, text owner, paste, Ctrl-Enter submits, soft-wraps, grapheme editing, Ctrl-Z/Ctrl-Y undo, Alt+arrows/Ctrl-W word moves, scrolls to the cursor; `.max_bytes(n)` also on `input`, with `byte_counter(value, Some(n))`; `.max_by(|s| len)` + `byte_counter_with(used, Some(n))` for a custom measure), `select(items, Option<usize>, |i| Msg).open(bool, |o| Msg).highlight(i, |i| Msg).id(..)` (unfolds in place), `filter(query, placeholder, |s| Msg).on_close(msg).scorer(f)` + `.rank(&items)` (never focused: owns typing while a list keeps the arrows; Esc clears then closes), `command_palette(vec![Command::new(label, msg).hint(..)], query, selected, on_query, on_select, on_close)` (last child, only while open; `selected` indexes the visible rows).
- `list(Vec<String>, selected, |i| Msg).on_activate(|i| ..).scroll(&Scroll).id(..)`
- `list_rows(Vec<Row>, selected, |i| Msg)`: `Row::new(label).status("✓11").secondary("path").tail("(3)")` (secondary cut first, then label; status and tail never; `.on_context(|row, x, y| Msg)` on right click, then `context_menu(vec![Command::new(..)], (x, y), sel, on_select, on_close)` as last child, entries per row kind)
- `table(&[headers], rows, &[Col], selected, |i| Msg)` (same builder) `tabs(&[titles], active, |i| Msg).id(..)`
- Big/structured views, in `cascivo_tui::widgets`: `vlist`/`vtable(.., len, selected, |i| Msg, |i| cells)` (windowed, 100k rows ok), `tree(TreeNode::flatten(..), sel, on_select, on_toggle)` or windowed `tree_data(Rc<impl TreeData>, sel, |act: Act| Msg)` (`TreeRowRef` with lead/flag/glyphs/count/header); row look on vlist/vtable/tree: `.paint(|i, area, buf, cx, selected| ..)`, `.row_height(h)`, `.marker("")`, `.selection_class(..)`; `Scroll::scroll_by`/`follow_once`/`row_at`; `Mouse::item` = row under pointer (context menus), `hsplit`/`vsplit`/`list_detail`, `scroll_view(child, height, offset, |o| Msg)` (`scroll_view_following(.., line, ..)` keeps a row in view), `diff(text)`, `statusline(left, [Seg::new(..).priority(n)])` (`statusline_hints(hints, segs)` for left key hints, `statusline_class("", ..)` for no background), `spinner(frame, label)`, `rich([Run::new(..).fg(Role::X)])`, `hyperlink`/`clipboard_copy` (write escapes outside a frame).
- `progress(0.5, "cpu")` `sparkline(&[u64])`
- `modal(title, body, on_close)` (only while a flag is set, last child) `toasts(&[(Kind, String)])` last child, expire with `Cmd::tick`
- Layout: a container with no size and no growing child takes its intrinsic size (a one-line `row` is one line); wrapping `text` is measured at the width on offer.
- Overlays: `.overlay(Placement::Center | BottomRight | At(x, y))`; modal width via `.class("w-9/10")`. Theme: `Theme::default().with_transparent_bg(true).with_custom(n, rgb)` (classes `text-custom-N`); `Cmd::SetTheme("light".into())` keeps both; `with_custom_at(n, rgb, a256, Color)` fixes the 256/16-colour fallback, `with_custom_for("light", n, rgb)` a per-palette value. `Cmd::suspend(|| run_editor())` hands the terminal to a child and restores it. `Cmd`/`Dispatch`/`Placement`/`Resolve`/`ColorDepth`/`TuiError` are `#[non_exhaustive]`: matches need `_ =>`. `clipboard_copy_truncated(text)` -> `(seq, cut)`.
- Focusable widgets need `.id(..)`. Keep `Scroll` and `Cursor` handles in the app.
- Cmds: `Cmd::none() Cmd::Quit Cmd::Msg(m) Cmd::tick(ms, m) Cmd::batch([..]) Cmd::SetTheme("dark".into())`
  `Cmd::NextTheme Cmd::PrevTheme` `Cmd::focus("id") Cmd::FocusNext Cmd::FocusPrev` (after next view)
  `Cmd::task(|| Msg::Done(work()))` (worker thread; `run` needs `Msg: Send`; TestApp runs inline; `Cmd` is not Clone)
  Active theme: override `fn theme_changed(&mut self, name: &str) -> Cmd<Msg>` (called before init, then per switch).
- Input (opt in via `run_with(app, RunOptions { mouse: true, paste: true, focus_events: true, ..Default::default() })`):
  mouse routes to the topmost node with an `.id` (`Node::on_mouse(|m| ..)`, `m.is_click()`, `m.wheel()`, `m.local()`), bubbles up, then `App::mouse`;
  paste → text owner / `App::paste`; `App::terminal_focus(gained)`; `App::connect(waker)` + `waker.send(msg)` from threads.
  Filter field over a focused list: `.owns_text(|k| ..)` on the field node (printable keys go to it first). Custom text widget: `owns_text() -> true`, `on_paste`, `cx.set_cursor(x, y)` while focused.
- Keys: `bind("g g", "top", m)` + `group("g", "goto")` (which-key popup), `pin("esc")` (kept by `keyhints` when narrow), `Cmd::ToggleHelp` + `fn help(&self) -> Vec<HelpSection>` (`HelpSection::new("Files").row("d", "delete").scope("files")`).
- Themes: arcade brutalist corporate cyberpunk dark flat light midnight minimal pastel terminal warm.

## Common errors

- `unknown class "bg-primary": did you mean "bg-accent"?` - take the suggestion; it is always a real class.
- `out of range "gap-99"` - numbers are capped (0..=64).
- `variant not allowed` - `focus:` and friends accept only colour and modifier tokens.
- `invalid key "..."` - chords look like `q`, `ctrl+k`, `shift+tab`, `esc`, `enter`, `f5`.
- A red error panel at run time names the same problem; `q` or `ctrl+c` quits.
- Widget not focusable: missing `.id(..)`. Modal under the page: not the last root child.

## Self-verify with TestApp

```rust
let mut t = TestApp::new(Ui::default(), 60, 12).theme("dark");
t.press("right");                       // chord strings: "tab", "ctrl+k", "enter", "j"
assert!(t.render().unwrap().contains("Services"));
t.press("r");
assert_eq!(t.focused(), Some("yes"));   // modal traps focus
t.press("esc").advance(2000);           // virtual clock for Cmd::tick
assert!(!t.app().confirm);
```

Input: `t.click(x, y)`, `t.wheel(x, y, 1)`, `t.drag(a, b)`, `t.paste("..")`, `t.cursor()`; loop driver: `t.waker()`, `t.events([..])`, `t.pump()`, `t.send(m)`, `t.draws()`.
`render()` returns the screen as text; `cell(x, y)` gives symbol, colour roles and modifiers;
`render_to_string(&node, cols, rows)` renders one node. A `class` typo makes `render_to_string`
return `Err`. `t.assert_snapshot("name")` compares the screen with `tests/snapshots/name.txt`, writing it when missing or when `UPDATE_SNAPSHOTS=1`, and panics with a line diff otherwise. Run `cargo test` and fix until it passes, then run the app.

## Statusline, theme and text fields (#362)

- `Seg::pinned()` never drops. `Statusline::new(left)` / `::hints(h)`, then `.segs(..)`, `.separator(" · ")`, `.max_segments(cells)`, `.class(..)` and `.into()`.
- `Theme::with_custom_at_for("light", n, rgb, ansi256, ansi16)`: per-palette depth fallbacks.
- `input` and `textarea` keys:
  - Ctrl/Alt word moves and deletes, Ctrl+U/K kill, Ctrl+Z/Y undo/redo.
  - Shift+moves and Ctrl+A select. Ctrl+C/X/V use an internal clipboard and return `None` with no selection.
  - `Cursor`/`TextCursor` give `selection()`, `select(a, c)`, `clipboard()`. `.on_copy(f)` makes Ctrl+C a message.
- `textarea`: `TextCursor::rows()`, `height()`, `more_above()`, `more_below()`. `.word_wrap(true)`. The wheel scrolls without moving the caret.
- `byte_counter_by(value, max, measure)` measures once, at render time.
- Own event loop: `layout::render` returns `LayoutOut { cursor, hits }`. Call `Node::on_paste` on the focused node and `Node::handle_mouse` on the node `events::hit_test` finds, using `Mouse::new(.., hit.inner)`.

## Embedding list widgets

`VList` and `Tree` implement `Widget`: hold one in your widget and forward `render` / `on_key` /
`on_mouse`. `cx.with_item_sink(&cell)` collects row hits for your own router. `Scroll::window(body,
row_h, len, sel)` is the public window math. `.nav_keys(NavKeys::arrows_only().jump(true))` frees
`j`/`k`; `Tree` adds `.page`, `.space_fold`, `.directed_fold(true)` (`Act::Expand` / `Act::Collapse`).
`.selection_classes(focused, unfocused)` matches an app's selection look. `TreeRowRef`:
`.label_role`, `.alert(n, role)`, `.glyph_cells(&[..])`, `.min_label(n)`, `.keep_suffix(true)`.

## Own loops and pre-routing hooks

- `App::intercept_key(&k, focused) -> Option<Msg>` runs before widgets and keymaps (no modal; ctrl+c still quits); `App::raw_mouse(&ev, hit)` sees the full mouse event before bubbling; `App::resolve_key(&k, &route)` replaces `keys::route` (stable API) for own chord engines.
- `Mouse::clicks` (1/2/3 within `CLICK_INTERVAL`), `m.is_double_click()`.
- `Cmd::emit(bytes)` writes raw sequences (OSC 52) after the frame; `Cmd::MouseMotion(bool)` / `RunOptions::hover` toggle hover reports.
- `RunOptions { sync_updates, min_frame, panic_hook: Some(|t| redact(t)), draw_hook, .. }`; `Runtime::stats()`, `Runtime::kitty()`, `Runtime::cursor_shape()`.
- `cx.set_cursor_shape(CursorShape::Bar, true)` in `render`; reset on exit.
- `suspend_terminal(&opts, || child())` for hosts with their own loop (`Cmd::suspend` inside `run`).
- Tests: `TestApp::new(..).keyboard(KeyEncoding::Legacy)` (`ctrl+i` arrives as Tab), `t.key_event(ev)`, `t.take_emitted()`, `t.snapshot(&RoleLayers)`, `t.assert_snapshot_as("name", &RoleLayers)`.

## Statusline gaps, group caps and text-field driving (#366)

- `Seg::gap_before("  ")` replaces the separator before one segment. `Seg::group("keys")` + `Statusline::max_group("keys", cells)` caps one group; only that group drops, by priority.
- `textarea(..).caret_cell(true)`: the last column of each wrapped row stays free for the caret (fixes the caret lost at a full row with `word_wrap`).
- `textarea(..).submit_key(Chord::parse("enter")?)`: replaces Ctrl/Alt-Enter for `on_submit`; repeatable. With Enter as the key, Shift-Enter inserts a newline.
- Own loop, one node: `node.cursor_at(rect)`, `node.handle_mouse_in(mouse, rect)` (`Mouse::area` = `node.inner_area(rect)`), `node.on_paste(text)`.

## Own widget trees, clicks, cursor shape, suspend hooks, snapshots (#366)

- Own tree, kit loop: `impl driver::Surface { update, render(area, buf, &DrawCx) -> Painted { hits, focus, cursor, cursor_shape }, event(&ev, &EventCx) }`; drive it with `driver::Driver::new(s, theme, w, h)` (`start`/`step`/`draw`/`take_emitted`) or `driver::run(s, opts)`. Gets `Cmd` handling, hover, capture, click counts, Tab focus, stats, draw hook, pacing.
- `events::ClickCounter::new().count(kind, target, now)` → 1/2/3; `reset()`, `with_interval(d)`.
- `term::set_cursor_shape(&mut out, CursorShape::Bar, blink)`, `term::reset_cursor_shape(&mut out)`.
- `suspend_terminal_with(&opts, SuspendHooks::new().before(pause).after(resume).hide_cursor(true), || child())`.
- `testing::plain_text(&buf)`, `testing::role_layers(&buf, &theme)`, `testing::assert_buffer_snapshot("name", &buf, &theme, &RoleLayers)`.

## Lists and trees for own loops (#366)

- `Scroll::scroll_by_deferred(d)` queues a wheel delta, applied and clamped at the next render; `pending()`, `detach()`.
- `NavKeys::apply(&key, selected, len, page) -> Option<usize>`: list keys for your own table or select (`Enter` is yours).
- `.selection_mono("reverse")` on `VList` / `Tree`: selection class used only at `ColorDepth::None` (`NO_COLOR`).
- `Tree`: `.indent(cells)`, `.fold_column(FoldColumn::Always | Auto | Never)`, `.paint_row(|i, area, buf, cx, sel| ..)` (painter owns the row, clicks no longer fold), `.page_size(n)`.
- `TreeData::columns(i) -> Vec<TreeCol>`: right-hand columns, `TreeCol::new` / `muted` + `.role .gap .drop_order .keep`; lowest `drop_order` drops first, `keep(true)` never.
- `tree_key(&key, &data, selected, page) -> Option<Act>` and `tree_key_with(.., NavKeys, directed)`: tree keys without a `Tree`.

## Loop driver (#370)

- `RunOptions { pass_ctrl_c: true, .. }` (or `set_pass_ctrl_c`): surface/app sees `ctrl+c` first; quits only if unhandled.
- `RunOptions { fixed_viewport: true, .. }`: no size query per frame; sized from `Event::Resize`.
- `RunOptions { frame_hook: Some(FrameHook::new(|s: FrameStats| ..)), .. }`: after each flush, `render`, `flush`, `latency` (input → flush). Own loops: `Driver::frame_done(began, flushed)`.
- `Cmd::suspend_map(|| run_editor(), |code| Msg::Edited(code))`; own loops: `take_handovers()` + `Handover::run()`.
- `let (waker, inbox) = inbox();` before the loop, then `run_with_inbox(app, opts, (waker, inbox))` / `driver::run_with_inbox`.
- `ClickCounter::count_at(kind, target, Instant::now())`.

## Row state, shrinking columns and snapshot layouts (#370)

- `Tree::plain_selection(true)`: selected row drops role colours (legible over any selection bg); finer: override `TreeData::row_selected(i, selected)`.
- `TreeCol::shrink_to(n)`: column loses its last cells down to `n` at its `drop_order` turn, then drops unless `.keep(true)`. Role per glyph: one `TreeCol` per glyph, `.gap(0)`, same `drop_order`, `keep` on the first `n`.
- `Tree::fold_role(Role::Muted)`: colour for the `▸`/`▾` column, leaf blanks included.
- `FoldColumn::Auto` asks `TreeData::has_branches()`; override it on big sources (default scans, `O(len)`).
- `NavKeys::handles(&key)`: is this a nav key, without a length (`apply` is `None` on `len == 0`); `apply(..).or((len == 0 && nav.handles(&key)).then_some(0))`.
- `testing::assert_buffer_snapshot_at(path, &buf, &theme, &fmt)` (path as given) and `PlainText::keep_blank_rows()` (one line per buffer row).

## Statusline and text fields (#370)

- `Statusline::lead_gap(n)`: cells before the first right segment (default 2). `Statusline::hint_separator(sep)` + `fit_hints_sep(hints, width, sep)`: separator between left hints (default `·`).
- `TextCursor::row_starts() -> Vec<usize>`: `char` offset each displayed row starts at, last render.
- `textarea` submit chords (`submit_key`, default Ctrl/Alt-Enter) ignore `KeyEventKind::Repeat`: a held key submits once.

## Loop idle poll and buffered frames (#373)

- `RunOptions { input_poll: Some(Duration::from_millis(500)), .. }`: input-thread poll interval (default 50 ms, floor 1 ms); longer = fewer idle wake-ups, slower suspend/exit by one interval.
- `run` / `driver::run` buffer each frame and flush once (inside the sync update): one `write` per frame. Automatic.

## Snapshot strictness and textarea edit API (#373)

- Snapshot screens ending in `\n` (`PlainText::keep_blank_rows`) now match their own file. `UPDATE_SNAPSHOTS`: any non-empty value except `0`. `SNAPSHOTS_STRICT` (same rule): a missing file panics instead of being written (set on CI).
- `TextCursor::replace(text, range, with) -> String`: char-range edit from outside, one undo step, cursor after `with`.
- `textarea(..).submit_key_fn(|key| bool)`: run-time submit test; combines with `submit_key`, replaces the default Ctrl/Alt-Enter.
- `textarea(..).tab_width(Option<usize>)`: pasted tab → n spaces (default `Some(4)`), `None` keeps the tab.
