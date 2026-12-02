# `design check` rules

One line per finding: `level rule selector xN - message -> fix`. `error` fails the run (exit 1);
`warn` only lowers the score. `--max N` caps the list (default 20); `--json` gives everything.

| Rule                                                 | Category  | Checks                                                         |
| ---------------------------------------------------- | --------- | -------------------------------------------------------------- |
| `overflow`                                           | mobile    | No sideways scroll at 320, 360, 390 and 414px                  |
| `touch-target`                                       | mobile    | Interactive elements are 44x44px on touch (error under 24)     |
| `axe/<id>`                                           | a11y      | axe-core, WCAG 2.2 AA                                          |
| `contrast`                                           | contrast  | Computed text colour against its background, 4.5:1 (3:1 large) |
| `token/spacing`, `/font-size`, `/radius`, `/color`   | tokens    | Computed values sit on the page's cascivo scales               |
| `scale/spacing`, `scale/colors`                      | tokens    | A page without cascivo: 4px grid, at most 12 colours           |
| `hierarchy/h1`, `/heading-order`                     | hierarchy | One `<h1>`, levels descend one step at a time                  |
| `hierarchy/body-text`, `/line-length`, `/font-sizes` | hierarchy | Running text >=16px, lines <=80ch, at most 6 font sizes        |

## The project's own tokens are on-scale

A value passes the `tokens` rules when it matches a custom property the page defines on `:root`,
or a token in the front matter of `DESIGN.md` (`colors`, `spacing`, `rounded`,
`typography.*.fontSize`). `check` reads `./DESIGN.md` when it is there; `--design <path>` names
another. So a chosen palette or display size is not a finding once it is declared; a literal
that is declared nowhere still is.

## Usual fixes

- `overflow`: `min-inline-size: 0` on the flex/grid child, `max-inline-size: 100%` on media,
  `flex-wrap: wrap` on rows, `overflow-x: auto` on a wide table's wrapper.
- `touch-target`: `min-block-size: var(--cascivo-target-min-coarse, 2.75rem)` and the same
  inline size, inside `@media (pointer: coarse)` if the desktop size must stay small.
- `contrast`: use the colour the fix names, or a text token (`--cascivo-color-foreground`,
  `--cascivo-color-text-subtle`) on a surface token.
- `token/*`: replace the literal with the token the fix names. If the value is part of the
  direction, declare it instead (front matter and `:root`).
- `hierarchy/line-length`: `max-inline-size: 65ch` on the text block.

Fix errors first, then warnings in list order. Do not silence a rule by hiding the element.
