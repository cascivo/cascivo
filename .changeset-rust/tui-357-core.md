---
'cascivo-tui': minor
---

- `Theme::with_custom_at(n, rgb, ansi256, ansi16)` fixes a custom slot's 256/16-colour value; `Theme::with_custom_for(theme, n, rgb)` gives a palette its own value, re-chosen on every theme switch (#357 A).
- `clipboard_copy_truncated(text)` cuts on a char boundary under `OSC52_MAX` and reports the cut (#357 F).
- `#[non_exhaustive]` on `Cmd`, `Dispatch`, `Placement`, `Resolve`, `ColorDepth`, `TuiError`: add a `_ =>` arm to exhaustive matches (#357 G).
- `Cmd::Suspend` / `Cmd::suspend(f)` runs `f` with raw mode, alternate screen, mouse, paste, focus and keyboard enhancement off, then restores and redraws, panic included (#357 M).
