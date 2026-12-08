# Sprint 2026-12: findings, round 2

Study session 2, 2026-12-08, on HEAD `8f284a2d` (WS1–4 and WS6 merged; WS5 pending). Round 1:
one verification survey and three surveys of new dimensions. Round 2: adversarial
re-verification of 38 claims (none dropped, 14 corrected). Measurements: 4-core container,
headless Chromium 1280×800, production React bundles, trusted Playwright input, 2–3 runs.
Verdicts: **R** = reproduced, **P** = partly true (the correction is in the row).

## Round 1 delivery check

All WS1–4 and WS6 steps were delivered and gates are green (`mcp` 186 tests, `cascivo` 688,
`site` 188, `links:check`, `single-import:size:check`, `site:size:check`,
`site:sitemap:check`, MSRV 1.88). Measured wins: MCP `list_components {}` 1.27MB → 44KB,
`search "date"` 37KB → 667B; icon barrel import 37KB → 423B gz; Spinner 7.9KB → 1.3KB gz;
docs critical path 787KB → 165KB gz; `cascivo list` warm 54–73ms (was 510–980ms).

| # | Leftover | Evidence | Verdict |
| --- | --- | --- | --- |
| L1 | DateRangePicker panel is 666px wide and stays in layout while closed, so the page scrolls horizontally at 320–414 (`scrollWidth` 682). The months never stack | `date-range-picker.module.css:31` and the panel rules | P (the trigger fits; the panel is the bug) |
| L2 | B3 (lazy ChartFrame toolbox/export) was skipped without a note. LineChart is 14.9KB gz, 1.1KB under its budget | `packages/charts/src/chrome/toolbox.tsx` | R |
| L3 | `select_component` misranks outside its golden queries: "choose one option from a list" → List…, "autocomplete search input" → Search, OtpInput…, "tooltip on hover" → HoverCard first | `packages/mcp/src/select.ts` | R |
| L4 | 280KB gz of deferred JS (preview and Shiki) loads on every component page and has no budget | `apps/site/scripts/size-check.mjs` | R |
| L5 | B5 added two local `dateFormat` caches instead of using the `format.ts` factories | `calendar.tsx:27`, `date-range-picker.tsx:21` | R (low) |
| L6 | `cascivo search buton` prints "No results" with no suggestion | `packages/cli/src/commands/search.ts` | R (low) |
| L8 | `chart/sankey` has no docs demo | `demos-coverage.test.ts:41` | R (low) |
| L10 | Eight site pages cast fetched JSON with `as` | `ChangelogPage.tsx:39`, `TokensPage.tsx:145`… | R (low) |

## Keyboard and accessibility

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| K1 | `Menu` never moves focus into the menu after it opens, so arrow keys, Home/End and typeahead do nothing. ArrowDown on the closed trigger does not open it. The focus effect runs before `showPopover()` | `menu/menu.tsx:42-48`, `popover/use-popover.ts:49-58` | R (jsdom hides it; needs a browser test) |
| K2 | In a nested TreeView, keydown bubbles to ancestor `treeitem`s: ArrowDown from a deep item jumps to the outermost ancestor, Enter on a leaf collapses the root, and focus is lost to BODY | `tree-view.tsx:219,326` (no `target` guard; `onFocus`/`onClick` have one) | R (worse than claimed) |
| K3 | AlertDialog is a `popover="manual"` div with `aria-modal="true"` but has no focus trap, the page behind it is clickable, and focus is not returned. Having no Escape is documented intent | `alert-dialog.tsx:57-83`, `alert-dialog.meta.ts:96` | P |
| K4 | ArrowDown opens DatePicker but focus stays in the input; the day grid is 4 Tabs away | `date-picker.tsx:243-248` | R |
| K5 | Menubar: ArrowLeft and ArrowRight inside an open menu do nothing | `menubar.tsx:161-183` | R1 only |
| K6 | The virtualized grid's `aria-rowindex` is off by one and the header row has none | `data-table.tsx:1552,1684,1846` | R1 only |
| K7 | Every row checkbox and row action has the same name ("Select row", "Actions") | `data-table.tsx:585,1580` | R1 only |
| K8 | axe `scrollable-region-focusable` (serious) on the open Combobox popup | `combobox.tsx` ~500 | R1 only |
| K9 | Deprecated `position-visibility: anchors-visible` | `hover-card.module.css:27`, `tooltip.module.css:77` | R1 only |

## Runtime performance

Baselines are fine for `pagination`/`virtualized` DataTable (10k rows: 29–32ms mount, sort
≤44ms), VirtualList (100k: 25ms) and chart hover (≤36ms).

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| P1 | A plain DataTable (no `pagination`, no `virtualized`) at 10k rows takes 1.9–2.4s to sort and 390–520ms to select one row; there is no guard | A row toggle alone costs 172–188ms in the DOM, so memoising rows saves little: the fix is a dev warning above about 1k rows plus docs | P (impact M) |
| P2 | Select-all starts one CSS transition per checkbox. Removing only the checkbox transition makes 10k rows 2.0–2.8s → 0.9–1.2s, and 500 rows 160 → 48ms | `checkbox.module.css:43` | R |
| P4 | TreeView at 10k nodes: ArrowDown takes 64–96ms | `tree-view.tsx:131-133` | P (low; deferred) |
| P5 | Combobox renders all options while closed (5k → 20k nodes, 191ms mount); typing takes 208–232ms | `combobox.tsx:208-211,511`; same shape in MultiSelect | P (impact M) |
| P6 | CommandMenu re-scores and re-sorts every item on every render, including ArrowDown (5k: 42–64ms) | `command-menu.tsx:285-292` | R1 only (low) |
| P7 | LineChart's hidden data table ignores `decimate`: 10k points give 30k nodes, 100k points take 2.2s to mount. BarChart has the same shape | `line-chart.tsx:374` | R |
| P8 | LineChart throws `RangeError` at 125k points (spread into `Math.min/max`); 11 chart files use the same pattern | `line-chart.tsx:211,339…` | R |
| O2 | `isDev()` reads `globalThis.process?.env`. Vite/Rolldown folds it correctly; **webpack 5** and esbuild given only `process.env.NODE_ENV` do not, so dev warnings ship to production there | `field.tsx:13`, `data-table.tsx:473`, `code-snippet.tsx:10`, `core/src/theme.tsx:19` | P (not Vite) |

## CLI and onboarding

Baseline: `cascivo create` scaffolds in about 45ms; `npm i` plus build gives a first render in
3 commands and about 16s; vendored components pass the strict tsconfig.

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| O1 | `cascivo.lock` keys are absolute paths, so after a clone or a move `doctor --drift` reports every file missing or reads the old checkout. The upgrade guide says to commit the lock | `add.ts:391-393`, `drift.ts:63` | R |
| O3 | `add` inside a `create` scaffold makes `doctor --ci` fail (forbidden `@cascivo/core`): `hasCopiedSource` doesn't look into `<name>/` subdirectories | `doctor.ts:111-121` | P (fix is S) |
| O5 | `init` tells adopters to add `import '@cascivo/tokens'`, which fails `tsc` (TS2882) on the current create-vite template, and is redundant because every theme already imports the tokens | `init.ts:266`, `light.css:5` | P (drop the line) |
| O7 | `loadConfig` swallows load errors and casts `mod.default`; a broken config silently writes to the default directory | `config.ts:86-91` | R |
| O9 | `update` never refreshes lock hashes and bumps the version when it skips conflicted files; `twoWayUpdate` never writes the lock; `update.ts` has no tests | `update.ts:138-151` | R (static) |
| O4/O8 | `create` claims that `add` writes the config (it doesn't); `init`/`add` run without a `package.json` | `create.ts:4471` | R1 only (low) |
| T1 | The `night` theme ships and is documented, but `theme add night` and `init --theme night` reject it | CLI `THEMES` list | R |
| T2 | `theme create` overlay: with a dark base, or the theme on `<html>`, the surface and text tokens are unset (unstyled). Light base on a container works | `theme.ts:57-61`, `theme-kit/src/css.ts:158` | P |
| T3/T5 | Generated header names the wrong file; `hashToConfig` casts unclamped numbers; `eject` prints a root-relative import | `hash.ts:17` | R1 only (low) |
| E1 | `tokens import` is in `--help`, is a stub that prints "cascade", and exits 0 | `tokens.ts:2` | R |
| E2 | Usage and validation errors exit 0 (`add`, `update`, `update nope --yes`, `theme add nope`, `theme create`) | | R |
| E3 | Unknown flags and invalid `--theme` values are accepted silently | | R1 only |
| E4 | `view nope` reports "Network error … check your internet connection" for a 404 | | R |
| E5/E6 | Non-JSON registry gives a raw parser error; `update` usage text disagrees with help | | R1 only (low) |

## MCP, skills and AI docs

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| M1 | `search_components` returns `[]` for multi-word intent queries ("form validation", "dark mode", "table pagination") | `packages/mcp/src/registry.ts:~322-346` | P (contiguous name phrases work) |
| M2 | `scaffold_view` takes the first 4 alphabetical tag hits ("a login form" and "settings page" give the same Button/Checkbox/CheckboxCard/DatePicker) and falls back to Badge | `scaffold-view.ts:12-27` | R |
| M3 | `validate_view` accepts bad enum values and unknown props (`variant:'bogus'` → valid) | | R |
| M4 | Manifests still list the old tone enums: Tag, Notification, Status | `tag.meta.ts:14,25,32`, `notification.meta.ts:55`, `status.meta.ts:31` | R |
| M5/M6 | Name resolution differs per tool (`get_context "data-table"` errors, `get_component "line-chart"` is not found); `get_context` not-found dumps 218 names | `context.ts:76`, `registry.ts:107` | R |
| M7 | `create_theme` is light-only | `theme.ts:200` | R1 only |
| M8 | Agents can't get per-unit `cv-*` classes or custom-element attributes and events through MCP (the scheme is explained in `get_guide contract`) | | P |
| M9/M10 | Remaining oversized responses (`get_guide` 40–57KB with no section parameter); silent empty results (`get_tokens {group:"bogus"}`, `validate_component {}` valid) | | R1 only |
| M12 | None of the 30 tools has annotations (`readOnlyHint`/`destructiveHint`). The tool list is 23,989B against a 24,000B budget, so any addition has to raise the budget on purpose | `server.test.ts:44` | R |
| M13/M14 | `spawnSync('npx -y cascivo')` is unpinned, has no timeout and blocks the server; theme enums disagree (12 vs 15) | `server.ts:265,439,520` | R1 only |
| D1 | AI-RULES says every chart takes `data` and never `series`; 8 of 32 charts take `series[].data` | `docs/AI-RULES.md:219` | P |
| D2 | AI-RULES and CLAUDE.md say Alert body text is `description` and that children render nothing; Alert renders `children` and has no `description` | `alert.tsx:54,76` | R |
| S1–S4 | `cascivo-create-theme` ignores `create_theme`/`theme create`; `cascivo-add` names `cascivo.config.json` and fetches the 1.66MB registry; `cascivo-extend` says WCAG 2.1 and has no validate loop; 5 of 13 skill descriptions lack a "Use when" clause | `skills/*/SKILL.md` | R/P |
| S5 | No skill covers the npm no-React stack (`@cascivo/elements` + `@cascivo/css` + htmx) | | R1 only |
| S6 | `llms.txt` is 83KB (~21k tokens) for an index | | R1 only |
| E7 | `t()` returns `''` for a missing message, giving empty aria-labels on version skew, with no dev warning | `i18n/src/messages.ts:77,109` | R1 only |

## Docs and non-React surfaces

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| G1 | No i18n, forms or DataTable server-data guide in `docs/` or `get_guide`. The i18n package README and scattered sections exist | `packages/i18n/README.md`, ENTERPRISE-READINESS §6 | P |
| G2 | `theme create`, `eject` and `tokens` appear in no `docs/*.md`; THEMING's "new theme" section is 5 lines; the theme-kit README has no body | THEMING.md:358 | R1 only |
| G3 | TESTING.md is indexed as covering a11y and visual tests but covers only Vitest; Next Pages Router is not mentioned; there is no a11y guide | docs/README.md:66 | R1 only |
| N1/N2 | Contract: 62 behaviour units, about 13 with elements; contract covers 162 of 218 entries; neither scope is stated | `contract.json`, CONTRACT.md:41 | R |
| N3 | The `@cascivo/elements` description and README list 7 of the 14 elements | `custom-elements.json` | R |
| N4/N5 | `@cascivo/solid` has 8 wrappers and no coverage statement; the `solid-htmx` README has no body | | R1 only |
| N6 | The `solid-htmx` example ships all of `cascivo.css` (55KB gz); per-unit imports give 22KB | | R1 only |

## Deferred

P4 (TreeView perf at 10k, edge case), P1's memoised row (small gain), N1's element coverage
(roadmap), making `ToneInput` the meta canonical beyond the enum lists, S6's llms split
(needs a design), D-docs Pages Router and the a11y guide (low).
