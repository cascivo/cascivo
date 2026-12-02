---
'@cascivo/design': minor
'cascivo': minor
---

`@cascivo/design`: a chosen look no longer counts against a page.

- `check(target, { design })` reads the front matter of the project's `DESIGN.md`: its `colors`,
  `spacing`, `rounded` and `typography.*.fontSize` values count as on-scale. Custom properties a
  page defines on `:root` count too, with or without a `DESIGN.md`. On a page without cascivo,
  declared lengths pass the 4px grid and declared colours do not use the colour budget.
  `cascivo design check` takes `--design <path>` and uses `./DESIGN.md` when it is there.
- `init({ direction })` writes a chosen direction over the theme's tokens: colours, a display and
  a body font stack, and one signature element. It returns the `:root` block that applies it
  (`directionCss()` gives the same block). `cascivo design init` takes `--accent`, `--primary`,
  `--background`, `--surface`, `--text`, `--font-display`, `--font-body` and `--signature`.
- `parseDesignMd()` is exported: the declared tokens of a `DESIGN.md`, as text.
