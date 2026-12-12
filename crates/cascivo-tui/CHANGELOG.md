# Changelog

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

## Unreleased

First release: class-string styling, cascivo themes, MVU runtime, `TestApp`, and the widgets
`card`, `heading`, `statusbar`, `progress`, `sparkline`, `button`, `input`, `list`, `tabs`,
`table`, `modal`, `toast`, `keyhints`.

Not yet: hex colors, margins,
absolute overlays, async `Cmd`.
