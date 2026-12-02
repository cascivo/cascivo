---
'@cascivo/design': minor
'cascivo': minor
'@cascivo/mcp': minor
---

`@cascivo/design`: `check()`, `see()` and `theme()` are implemented, and the package is no longer
a skeleton.

- `check(target)` audits a rendered page (URL or `.html` file): mobile overflow and touch targets
  at 320 to 414px, WCAG 2.2 AA (axe-core), text contrast, token adherence and hierarchy. It returns
  a 0-100 score per category and findings that each name a fix. Pages without cascivo are scored
  on a 4px grid and a colour count instead of tokens.
- `see(url)` saves a screenshot of at most 1280px and returns a text digest of at most 40 lines.
- `theme({ seed, mode, name })` derives a full theme stylesheet from one colour, with every
  text and surface pair adjusted to pass WCAG AA.

`@cascivo/mcp` adds `design_plan` and `design_check`, which run `cascivo design plan` and
`cascivo design check` in the project.

New skill `skills/cascivo-design` and guide `docs/USING-CASCIVO-DESIGN.md`.
