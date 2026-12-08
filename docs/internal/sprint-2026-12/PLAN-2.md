# Sprint 2026-12: implementation plan, round 2

Source: [FINDINGS-2.md](./FINDINGS-2.md). There are five workstreams with disjoint file sets,
each on its own branch, each ending with `pnpm ready` green. A workstream that touches a
published package also runs `pnpm isolated:check && pnpm pack:check` and adds a changeset.
No breaking changes, no publishing, no secrets. The root `package.json`, `scripts/ready.mjs`,
`scripts/gates.mjs` and `ci.yml` belong to WS5 (round 1): new gates live as test files and are
wired into the manifest after WS5 merges. Generated files change only through `pnpm regen`;
whoever merges second regenerates.

## WS7: Keyboard and a11y correctness (model: opus)

Scope: `packages/components/src/{menu,menubar,tree-view,alert-dialog,date-picker,date-range-picker,hover-card,tooltip}/**`,
plus a new browser keyboard test file under `packages/components/` (Playwright, not jsdom).

1. **K2:** add an `event.target !== event.currentTarget` guard to the item `onKeyDown`, with a
   3-level keyboard test.
2. **K1:** focus the first enabled item after the popover is actually open (from the `toggle`
   event, or `showPopover()` then focus in the same effect), and make ArrowDown on the trigger
   open the menu. Add a browser regression test, because jsdom focuses hidden nodes.
3. **K3:** rebuild AlertDialog on `<dialog>.showModal()` while keeping the props API. Escape
   stays blocked (`preventDefault` on `cancel`, the documented intent), and focus returns to
   the opener. Update the meta text and the test that queries `popover`.
4. **K4:** a keyboard open of DatePicker focuses the selected day (else today).
5. **L1:** DateRangePicker leaves layout while closed and stacks its months below `40rem`
   (`@container`). Run the 320/360/390/414 sweep.
6. **K5, K9:** Menubar ArrowLeft/ArrowRight inside an open menu; rename `anchors-visible` with
   the old value kept as the preceding fallback.

Acceptance: `vp run @cascivo/components#test`, the new browser test, axe on the changed
components, the narrow-viewport sweep, `pnpm ready`, `isolated:check`, `pack:check`.

## WS8: Runtime performance of heavy components (model: opus)

Scope: `packages/components/src/{data-table,combobox,multi-select,command-menu,field,code-snippet,calendar}/**`,
`packages/core/src/{theme.tsx,dev.ts}`, `packages/charts/src/**`,
`packages/i18n/src/messages.ts`, and a new `apps/bench/runtime/` with its own `package.json`
named `@cascivo/bench-runtime`.

1. Benchmark first: `apps/bench/runtime` is a Playwright harness that measures mount, sort,
   select-all, typing and ArrowDown (Event Timing plus DOM node count) for DataTable 1k/10k,
   Combobox 5k, CommandMenu 5k and LineChart 10k/150k. Record the baseline in its README.
2. **O2 + E7:** add a `devWarn()` helper in core with a bundler-replaceable
   `typeof process !== 'undefined' && process.env.NODE_ENV !== 'production'` guard, used by
   field, data-table, code-snippet and theme. i18n `t()` warns once per missing key in dev.
   Add a webpack 5 dist test proving the warning strings are removed.
3. **P2:** turn off the checkbox transition inside the table body. Target: 10k select-all
   ≤ 1.3s.
4. **P1 + K6 + K7:** dev-warn when `rows.length > 1000` with neither `pagination` nor
   `virtualized`, and document the threshold in meta. Fix `aria-rowindex`. Accept
   `labels.selectRow` as `(row) => string` (additive).
5. **P5 + K8:** Combobox and MultiSelect render options only while open, keeping the
   `aria-controls` target mounted. Move the overflow onto the listbox for axe.
6. **P7 + P8 + L2:** add a single-pass `extent()` in the charts engine to replace every spread
   into `Math.min/max` (test at 200k points). The fallback data table uses the decimated
   series, with an "N of M" caption. Then try the lazy toolbox/export (B3); if `rsc:check`
   fails, record why in the changeset.
7. **P6, L5:** CommandMenu scores only when the query changes; calendar and date-range-picker
   use the `format.ts` factories. (Coordinate with WS7 on date-range-picker: WS7 owns its CSS
   and markup, WS8 only the formatter line, so merge WS7 first.)

Acceptance: the bench shows each target (record before and after), `single-import:size:check`
(LineChart budget), `rsc:check`, `ssr:check`, `pnpm ready`, `isolated:check`, `pack:check`.

## WS9: CLI onboarding and error messages (model: opus)

Scope: `packages/cli/src/**`, `packages/theme-kit/src/**`, `skills/cascivo-add/`,
`skills/cascivo-create-theme/`.

1. **O1:** lock keys become cwd-relative POSIX paths; the reader accepts old absolute keys and
   rewrites them on the next write. Test a moved project.
2. **O9:** `update` recomputes hashes for written files, keeps the old version when any file
   was skipped, and `twoWayUpdate` writes the lock. Add `update.test.ts`.
3. **O3:** `hasCopiedSource` looks one level down, so a scaffold plus `add` counts as hybrid.
4. **O5, O4, O8:** drop the redundant tokens import from `init`, fix the `create` text, and
   warn when there is no `package.json`.
5. **E2, E3, E4, E5, E6, E1, L6:** every error path sets `exitCode = 1` (table test); reject
   unknown flags and validate `--theme`; map a 404 to "not found" plus suggestions; a non-JSON
   registry gets a hint; align `update` usage; hide `tokens import` from help; `search`
   suggests the nearest names. Changeset: exit-code fix.
6. **O7:** parse the config as `unknown`, print the load error and exit 1, and warn on unknown
   keys (no hard reject).
7. **T1, T2, T3, T5:** derive the theme list from the real `data-theme` values (include
   `night`); the `theme create` overlay emits the base tokens so dark/root use works (render
   test); clamp `hashToConfig`; fix the header and the `eject` path.
8. **S1, S2:** rewrite both skills around `cascivo theme create`, `list --json` and `search`;
   add "Use when" clauses.

Acceptance: `vp run cascivo#test`, `vp run @cascivo/theme-kit#test`, a scripted
`create → add → doctor --ci` smoke test passing in a temp dir, `pnpm ready`, `isolated:check`,
`pack:check`, then `pnpm regen` (cmdspec).

## WS10: MCP and agent knowledge (model: opus)

Scope: `packages/mcp/src/**`, `packages/mcp/readme.body.md`, `docs/AI-RULES.md`, the
`CLAUDE.md` prop-vocabulary line (D2 only), `scripts/checks/vocabulary.test.ts`,
`packages/components/src/{tag,notification,status}/*.meta.ts`, `scripts/llms/generate.ts`,
`skills/cascivo-extend/`, `skills/cascivo-design-page/`, `skills/cascivo-add-template/`, and a
new `skills/cascivo-htmx/`.

1. **M5 + M6:** one `resolveName` (kebab, Pascal, last path segment, alias) used by every tool;
   every not-found goes through `notFoundMessage`.
2. **M1 + L3:** tokenise search with stopwords and per-token scoring, keeping the whole-phrase
   score on top; add intent synonyms (autocomplete → Combobox, choose one → Select/RadioGroup,
   hover → Tooltip); extend the golden tests in `select.test.ts` and `registry.test.ts`.
3. **M2:** `scaffold_view` uses the `selectComponent` ranking, with no Badge fallback (return
   a hint instead). Add golden tests for login form, settings page and dashboard.
4. **M3:** `validate_view` checks props against `buildGrammar`: a bad enum value is an error,
   an unknown prop is a warning.
5. **M12 + M8 + M10 + M9:** raise the tool-list budget deliberately (record the new number and
   why), add `readOnlyHint`/`destructiveHint` to all 30 tools, add
   `get_component {target:"html"}` (contract classes and element tag, attributes and events),
   return errors with valid values instead of silent empties, and add `get_guide {section}`
   with a heading index.
6. **M7, M13, M14:** `create_theme {scheme}`; pin the spawned CLI version, make it async with
   a timeout, and add `cwd`; one theme list.
7. **M4, D1, D2:** canonical tone values in the three manifests and extend the vocabulary
   guard; correct the chart `data`/`series` row and the Alert `description` row (AI-RULES,
   CLAUDE.md, the test comment); `pnpm regen`.
8. **S3, S4, S5:** `cascivo-extend` adds the `validate_component` loop and says WCAG 2.2; add
   "Use when" clauses; new `cascivo-htmx` skill for elements + css + htmx.

Acceptance: `vp run @cascivo/mcp#test` (including new goldens and the size budget),
`pnpm llms:check`, `pnpm meta:check`, `pnpm ready`, `isolated:check`, `pack:check`.

## WS11: Guides and non-React surfaces (model: sonnet)

Scope: new `docs/{I18N,FORMS,DATA-TABLE-SERVER}.md`, `docs/THEMING.md`, `docs/TESTING.md`,
`docs/README.md`, `docs/CONTRACT.md`, `packages/theme-kit/readme.body.md`,
`packages/elements/{README.md,readme.body.md,package.json description}`,
`packages/solid/readme.body.md`, `apps/examples/solid-htmx/**`, `apps/site/**`.

1. **G1:** I18N.md (from the package README: locale, catalogues, `labels`, formatting), FORMS.md
   (`createForm`, schema, async submit, server errors, Field wiring), DATA-TABLE-SERVER.md
   (server mode: paging, sort, filter, loading, errors). Each snippet is type-checked by an
   existing docs-snippet gate if there is one, else by a test in `apps/site`.
2. **G2, G3:** a "Custom theme with the CLI" section in THEMING (`theme create`, `eject`, typed
   `CascivoToken`), a theme-kit README body, and a corrected TESTING index line.
3. **N2, N3, N4, N5:** state the contract scope (162 of 218, which tiers) and the element and
   Solid coverage; generate the elements table from `custom-elements.json` (all 14); write the
   solid-htmx README body.
4. **N6:** switch the solid-htmx example to per-unit CSS imports (target ≤ 25KB gz) and
   document the recipe.
5. **L4, L8, L10:** a deferred-weight budget in `apps/site/scripts/size-check.mjs` (record the
   current 280KB, cap just above it), a Sankey demo, and validators instead of `as` in the
   eight pages.
6. List the three new guides in the site's guide navigation. WS10 registers them in
   `get_guide` once both have merged.

Acceptance: `vp run @cascivo/site#build`, `pnpm links:check`, `pnpm docs-routes:check`,
`site:size:check`, `elements:check`, the solid-htmx build, `pnpm ready`.

## Order and conflicts

- All five can start at once. Merge WS7 before WS8 (they share `date-range-picker`: WS7 owns
  the CSS and markup, WS8 only the formatter).
- WS10 and WS11 both touch guide lists: WS11 merges first, then WS10 adds the new guides to
  `get_guide`.
- WS8's bench and every new test-file gate are wired into `scripts/gates.mjs` after WS5 merges.
- `registry.json`, llms and cmdspec: regenerate after each merge.
