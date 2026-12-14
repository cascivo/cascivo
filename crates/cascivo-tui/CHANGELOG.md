# Changelog

## 0.8.0

### Minor Changes

- `RunOptions::input_poll` sets the input thread's poll interval (idle wake-ups); `run` / `driver::run` buffer each frame and flush it once, inside the synchronized update.

- Snapshots: a screen ending in a newline matches its own file; `UPDATE_SNAPSHOTS` accepts any non-empty value except `0`; `SNAPSHOTS_STRICT` panics on a missing file. Textarea: `TextCursor::replace`, `submit_key_fn`, `tab_width`.

## 0.7.0

### Minor Changes

- Loop driver options from #370, all opt-in: `RunOptions::pass_ctrl_c` (and `set_pass_ctrl_c` on `Driver` / `Runtime`) lets the app see `ctrl+c` first; `RunOptions::fixed_viewport` sizes the viewport from resize events instead of querying the terminal each frame; `RunOptions::frame_hook` (`FrameHook`, `FrameStats`) reports render, flush and input-to-flush latency per frame, also via `frame_done`; `Cmd::suspend_map` / `Cmd::SuspendMap` hand the terminal over and deliver the result as a message (`take_handovers`, `Handover`); `inbox()` + `run_with_inbox` / `driver::run_with_inbox` make the waker before the loop; `ClickCounter::count_at` takes an `Instant`.

- Add tree row-state and list APIs from #370: `TreeData::row_selected` and `Tree::plain_selection`, `TreeCol::shrink_to`, `Tree::fold_role`, `TreeData::has_branches` (used by `FoldColumn::Auto`), `NavKeys::handles`, `testing::assert_buffer_snapshot_at` and `PlainText::keep_blank_rows`.

- Add `Statusline::lead_gap` and `hint_separator`, `fit_hints_sep` and `TextCursor::row_starts`; textarea submit chords ignore key repeats (#370).

## 0.6.0

### Minor Changes

- Add list and tree APIs for apps with their own loop: deferred scroll, `NavKeys::apply`, `selection_mono`, tree `indent`/`fold_column`/`paint_row`/`page_size`, `TreeData::columns` and `tree_key`.

- Runtime for apps with their own widget tree (#366 G–K): `driver::Surface` + `driver::Driver` /
  `driver::run` give an app's own render, hit map and focus ring the kit loop (commands, `Cmd::Emit`,
  hover, click counts, focus, stats, draw hook, pacing); `Runtime` now runs on the same core. Also a
  public `events::ClickCounter`, `term::set_cursor_shape` / `reset_cursor_shape`,
  `suspend_terminal_with` + `SuspendHooks` (before/after callbacks, `hide_cursor`) and snapshot
  formats over any `Buffer` (`testing::plain_text`, `role_layers`, `assert_buffer_snapshot`).

- Statusline `Seg::gap_before`, `Seg::group` and `Statusline::max_group`; textarea `caret_cell` and `submit_key`; `Node::cursor_at`, `Node::inner_area` and `Node::handle_mouse_in` for a host's own loop (#366).

## 0.5.0

### Minor Changes

- Runtime gaps from #362 (widgets and runtime 7–18): public `suspend_terminal` and `kitty_keyboard_supported`, `Mouse::clicks` (double and triple click), `App::intercept_key`, `App::raw_mouse` and `App::resolve_key` (with `keys::route` documented as a stable embedding API), `Cmd::MouseMotion` and `RunOptions::hover`, DEC 2026 `sync_updates` and `min_frame` frame pacing, `Cmd::Emit` for raw host bytes, `RenderCx::set_cursor_shape`, `Runtime::kitty`, a `panic_hook` text filter, `Runtime::stats` with a draw hook, and `TestApp` key encodings (kitty, legacy) plus pluggable snapshot formats (`RoleLayers`).

- Statusline, theme and text-field additions from #362: pinned statusline segments, a `Statusline` builder with a separator and a segment width cap, per-palette 256/16-colour fallbacks (`Theme::with_custom_at_for`), `Ctrl+U`/`Ctrl+K` kills, selection with cut/copy/paste in `textarea` and `input`, word moves, word delete, undo/redo and kills in `input`, textarea scroll state, wheel scrolling that keeps the caret, a word-wrap mode and `byte_counter_by`.

- Embeddable list widgets (#362): `VList` and `Tree` implement `Widget`; public `Scroll::window`, `set_view` and `follow`; `RenderCx::with_item_sink`; `NavKeys` (arrows only, `g`/`G`, pages, `Space` fold); `Tree::directed_fold` with `Act::Expand` / `Act::Collapse`; `TreeRowRef` label role, alert count, glyph cells and `min_label`; focus-aware `selection_classes`.

## 0.4.0

### Minor Changes

- - `Theme::with_custom_at(n, rgb, ansi256, ansi16)` fixes a custom slot's 256/16-colour value; `Theme::with_custom_for(theme, n, rgb)` gives a palette its own value, re-chosen on every theme switch (#357 A).
  - `clipboard_copy_truncated(text)` cuts on a char boundary under `OSC52_MAX` and reports the cut (#357 F).
  - `#[non_exhaustive]` on `Cmd`, `Dispatch`, `Placement`, `Resolve`, `ColorDepth`, `TuiError`: add a `_ =>` arm to exhaustive matches (#357 G).
  - `Cmd::Suspend` / `Cmd::suspend(f)` runs `f` with raw mode, alternate screen, mouse, paste, focus and keyboard enhancement off, then restores and redraws, panic included (#357 M).

- - `vlist` / `vtable` / `tree`: row painter `.paint(|i, area, buf, cx, selected| ..)`, `.row_height(h)` for multi-line rows, `.marker(..)` (`""` for none) and `.selection_class(..)`.
  - `Scroll::scroll_by(d)` detaches the window from the selection until the next key move (`Scroll::follow_once`); `Scroll::row_at(i)` gives a row's screen cell for anchoring popups.
  - `vlist` and `tree` handle the mouse: a click selects (a second click activates), the wheel scrolls the view without moving the selection; `vlist` gains `.on_context`.
  - `tree_data(data, selected, on_act)`: a windowed tree over a `TreeData` (`len`, `row(i) -> TreeRowRef`) read only for visible rows, with lead glyph, trailing flag, right-aligned glyph column, count and bold header rows, and one `Act` callback (move, fold, activate, context). `tree` / `TreeNode::flatten` are unchanged.
  - Per-item hits: `Hit::item` and `Mouse::item` (`RenderCx::hit_item`), set by `list`, `table`, `vlist`, `vtable` and `tree`, so a click or a context menu gets the row. Breaking for code that builds `Hit` or `Mouse` with a struct literal (use `Mouse::new(..).with_item(..)`).

- - `statusline_class` / `statusline_hints` / `statusline_hints_class`: own classes (empty = plain footer) and left key hints fitted to the width the segments leave.
  - `textarea`: undo/redo (Ctrl-Z, Ctrl-Y), word moves (Ctrl/Alt+Left/Right), word delete (Ctrl-W, Ctrl/Alt+Backspace/Delete).
  - `textarea` and `input`: `max_by(|s| usize)` custom measure for `max_bytes` (paste clipped against it) and `byte_counter_with(used, max)`.
  - `textarea` soft-wraps at the width (`.wrap(false)` to scroll sideways); `TextCursor::top` now counts displayed rows.
  - `textarea` and `input` edit and move by grapheme cluster.

## 0.3.0

### Minor Changes

- Downstream findings from #352. Breaking: `Dispatch::Prefix` and `Cmd::ToggleHelp` are new variants, and `keyhints` needs `M: 'static`.

  - New widgets in `cascivo_tui::widgets` (#352): windowed `vlist`/`vtable` with styled `Cell`s, `tree` with
    `TreeNode::flatten`, `hsplit`/`vsplit`, `list_detail`, `scroll_view`, `diff`, `statusline` with
    prioritised right-aligned segments, `spinner`, `rich` styled text runs (`Run`), and OSC 8
    `hyperlink` / OSC 52 `clipboard_copy` helpers.

  - `textarea` (multi-line, `TextCursor`, paste, text owner, hardware cursor), `select` (dropdown that
    unfolds in place, keyboard and mouse), `filter` (a text-owning filter field next to a list; Esc
    clears then closes; pluggable `Scorer`, default `fuzzy_score`, `filter_rank`) and `command_palette`
    (modal with fuzzy filter, `Command`, runs the chosen message), which reuses the filter's scoring.

  - `hover:` class variant (colour/modifier only): applies to the node under the pointer
    (`StateFlags::hovered`, `render_with`, `Runtime::hovered`). `StateFlags` and `ClassStyle` gain a field.
    The command palette shows shortcut hints as `Row` tails.

  #### Input and events (#352)
  - Mouse: every render records a hit map (`LayoutOut::hits`, `events::Hit`, `hit_test`). Click, wheel,
    drag (with capture), hover (`Runtime::hovered`) and right click route to the topmost node with an
    id (`Widget::on_mouse`, `Node::on_mouse`), bubble to ancestors, then `App::mouse`. A left click
    focuses; under a modal only its subtree is hit and an outside click goes to the modal root.
    `button`, `list`, `table`, `tabs` and `input` handle clicks; `list`/`table` also the wheel.
  - `RunOptions { mouse, paste, focus_events, kitty_keyboard }` (opt-in). Bracketed paste goes to the
    text owner (`Widget::on_paste`, else typed char by char), then `App::paste`; `input` inserts it at
    the cursor. `App::terminal_focus` reports focus in/out.
  - Hardware cursor: `RenderCx::set_cursor`, `LayoutOut::cursor`, `Runtime::cursor`; `input` sets it
    while focused.
  - Text owner: `keys::route` sends printable keys and pastes to the text owner (a focused
    `Widget::owns_text`, or `Node::owns_text`) first; other keys fall through to widgets, keymaps and
    focus, then the owner. `dispatch` is kept unchanged.
  - Key sequences: `Keymap::bind("g g", ..)`, `Keymap::group`, `resolve`, `continuations`; a which-key
    popup (`which_key`) while a prefix is pending. New `Dispatch::Prefix` variant (breaking for
    exhaustive matches).
  - Keymap help: `Cmd::ToggleHelp` (new variant), `App::help`, `HelpSection`, `help_sections` (app
    sections first, ordered by the focused container), `keymap_help`.
  - Key hints fit the width: whole hints drop from the end, `Keymap::pin`ned ones stay; `hint_bar`,
    `fit_hints`, `Hint`. `keyhints` now needs `M: 'static` and no longer cuts a single hint with `…`.
  - Event loop: one channel for input, `Waker` (`App::connect`) and task results; draws coalesce.
    `TestApp` gains `click`, `right_click`, `wheel`, `drag`, `hover`, `mouse`, `paste`,
    `terminal_focus`, `cursor`, `runtime`, and an event-loop driver: `waker`, `events`, `pump`, `send`,
    `draws`.

  - Render fixes and options from #352: a border title takes an explicit `border-<role>` colour (bold
    only on `border-thick` / `border-double`); `Placement::At(x, y)` anchors an overlay inside its host;
    `Theme::with_transparent_bg` keeps the terminal's own background and `Theme::with_custom` +
    `Role::Custom(n)` (`text-custom-N`, `bg-custom-N`, `border-custom-N`) add app colours, both kept by
    `Cmd::SetTheme`; wrapped `text` keeps its leading indentation; `w-N`, `min-w-N`, `max-w-N` go to 512
    and `w-4/5`, `w-9/10` (and `h-`) are added; `list_rows` / `Row` give list rows a width-aware status
    cell, muted secondary text and a tail that never truncates.

  #### Round 2 (#352)
  - `List::on_context(|row, x, y| ..)` emits on a right click over a row; `context_menu(items, (x, y),
selected, on_select, on_close)` is a focus-trapping `Placement::At` menu of `Command`s that the app
    builds per row kind (Enter / second click runs, Esc / outside click closes).
  - Narrow `list_rows` rows cut the label first; status and tail keep their width (regression-tested).
  - `scroll_view_following(child, height, offset, line, ..)` keeps a content row in view; `textarea`
    already followed its cursor and now has a regression test.
  - `textarea` and `input` gain `.max_bytes(n)` (edits past it rejected, pastes clipped on a char
    boundary) and `byte_counter(value, max)` is a live `used/max` label.

## 0.2.1

### Patch Changes

- Pastel theme: muted text is a touch darker (oklch L 0.535 → 0.52) so it clears WCAG AA on tinted alert rows.

## 0.2.0

### Minor Changes

- New crate `cascivo-tui`: a ratatui toolkit with class strings, cascivo themes, an MVU runtime,
  a headless `TestApp`, and 13 widgets.

- Wrapping `text` now reports its wrapped height, so its tail is no longer cut off. A container with
  no size class and no growing child takes its intrinsic size instead of a share of the free space.
  `input` no longer draws a built-in leading space (add `px-1` for an inset). New
  `TestApp::assert_snapshot(name)` with `UPDATE_SNAPSHOTS=1`. `Theme` is re-exported at the crate root.

- Runtime commands from adopter feedback: `Cmd::Focus(id)` / `Cmd::focus`, `Cmd::FocusNext` and
  `Cmd::FocusPrev` (applied after the next view); `Cmd::Task` / `Cmd::task` runs a closure on a worker
  thread and feeds its result to `update` (`TestApp` runs it inline; `run` and `run_with` now require
  `Msg: Send`; `Cmd` is no longer `Clone`); `Cmd::NextTheme` / `Cmd::PrevTheme` cycle the built-in
  themes, and the new `App::theme_changed` hook reports the starting theme and every switch.
