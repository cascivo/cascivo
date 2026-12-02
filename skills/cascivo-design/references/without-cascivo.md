# Projects that do not use cascivo

`design check`, `design see` and `design plan` need no cascivo components in the project.

- **Install:** `pnpm add -D @cascivo/design playwright cascivo` (dev only; nothing ships).
- **`init`:** still run it. `DESIGN.md` then records cascivo's scales as a neutral baseline.
  Replace its token table with the project's own tokens if it has them.
- **`plan`:** read the slots, states and rules. Ignore the component names; map each slot to
  the project's own component.
- **`check`:** the report's `cascivo` field is `false`, and the `token/*` rules are replaced by
  `scale/spacing` (4px grid) and `scale/colors` (at most 12 colours). Mobile, a11y, contrast and
  hierarchy rules are the same. The score is comparable across both kinds of page. Lengths and
  colours the project declares (custom properties on `:root`, `DESIGN.md` front matter) pass the
  grid and do not count toward the 12.
- **Fixes:** a fix that names a `--cascivo-*` token means "use the project's nearest scale value".

To adopt cascivo later: `npx cascivo init`, then `npx cascivo add <component>`.
