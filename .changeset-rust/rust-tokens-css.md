---
'cascivo-html': minor
'cascivo-html-cli': minor
---

Token stylesheet without `.cv`: `tokens_css(theme, target)` returns only the `--cascivo-*` design tokens as plain CSS (`:root{…}` plus an optional `[data-theme=…]` block; `Err` for an unknown theme; lowered for `Target::Blitz`), and `cascivo-html tokens [--theme T] [--target blitz]` prints it. New `needs_lowering(css)`: when it is `false`, `lower_css(css)` returns the input unchanged. The `--cascivo-*` names are a stable public contract that follows semver.
