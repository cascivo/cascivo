---
'cascivo': patch
'@cascivo/mcp': patch
---

`theme add night` and `init --theme night` accept the shipped `night` theme; the CLI theme list is now guarded against the themes `@cascivo/themes` actually ships. `theme create` writes an overlay that carries its base surface and text tokens, so it works on a dark base and on `<html>`, and its header names the written file; the `--from` hash is validated and clamped. `eject` prints an import path relative to `src/`. `theme add nope`, `theme add` without a name and `theme create` usage errors exit with code 1.

`@cascivo/mcp`: `create_app` accepts the `night` theme, matching the CLI.
