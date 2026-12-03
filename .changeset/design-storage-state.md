---
'@cascivo/design': minor
'cascivo': minor
'@cascivo/mcp': minor
---

`cascivo design check` and `see` take `--storage-state <file>`, a Playwright storage state (cookies
and localStorage) loaded into every browser context, so a page behind a login can be audited. The
file is validated at the boundary and a bad one errors without printing cookie values. `check()`
and `see()` take `storageState`, and the `design_check` MCP tool takes `storageState`.

`npx cascivo design skill [--dir <skills-dir>] [--force]` writes the `cascivo-design` agent skill
to `.claude/skills/` from a copy shipped in the `cascivo` package: offline and version-matched.
