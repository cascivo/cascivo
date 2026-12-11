# Changelog

## Unreleased

### Minor Changes

- Render fixes and options from #352: a border title takes an explicit `border-<role>` colour (bold
  only on `border-thick` / `border-double`); `Placement::At(x, y)` anchors an overlay inside its host;
  `Theme::with_transparent_bg` keeps the terminal's own background and `Theme::with_custom` +
  `Role::Custom(n)` (`text-custom-N`, `bg-custom-N`, `border-custom-N`) add app colours, both kept by
  `Cmd::SetTheme`; wrapped `text` keeps its leading indentation; `w-N`, `min-w-N`, `max-w-N` go to 512
  and `w-4/5`, `w-9/10` (and `h-`) are added; `list_rows` / `Row` give list rows a width-aware status
  cell, muted secondary text and a tail that never truncates.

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

Not yet: `select`, `tree`, `textarea`, `command_palette`, `spinner`, hex colors, margins,
absolute overlays, mouse, async `Cmd`.
