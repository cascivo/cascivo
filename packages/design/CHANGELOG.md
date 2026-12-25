# @cascivo/design

## 0.2.1

### Patch Changes

- 98e1d78: Add versioned A2UI v1.0 catalogs and a signal-driven renderer with mixed catalogs, composition checks, bidirectional function RPC, and bounded JSONL/SSE streaming. Add offline MCP catalog/validation tools and agent guidance while preserving A2UI v0.9. Document the remaining nested-async and regex conformance limits.
- Updated dependencies [98e1d78]
  - @cascivo/tokens@1.6.1

## 0.2.0

### Minor Changes

- 6f709df: Graphite theme (#377). New `graphite` and `graphite-dark` themes (`data-theme="graphite"` /
  `"graphite-dark"`): graphite surfaces, Inter, pill controls, a working-blue accent, neutral
  ink primary, and one lime spark. The spark is a new semantic token every theme defines,
  `--cascivo-color-spark` (plus `-fg` and `-edge`), equal to the accent outside graphite. It is
  read only by the new `Status status="new"` unread dot and the new `accent` variant of
  `Button` and `IconButton`. Both also gain a `glass` variant for floating chrome. The CLI and
  MCP theme lists accept the two new names.

### Patch Changes

- Updated dependencies [6f709df]
  - @cascivo/tokens@1.5.0

## 0.1.2

### Patch Changes

- 8afc626: Regenerated from the sprint's component changes: the `cv-*` contract knows Modal's `onOpenChange` header and close slots and the Alert `info` variant; `cascivo design` plans see the updated registry; elements compile the new component exports.
- 8afc626: Tag, Notification and Status manifests now list the canonical tone vocabulary (`neutral | info | success | warning | danger` plus the `destructive`/`error`/`default` aliases), matching their `ToneInput` prop types.

## 0.1.1

### Patch Changes

- c893cab: `check` reads its rule catalogue, limits, weights, penalties and thresholds from one `spec.json`,
  shared with cascivo-blitz's native audit so the two cannot drift. No behaviour change.
- bf7693e: Pastel theme: muted text is a touch darker (oklch L 0.535 → 0.52) so it clears WCAG AA on tinted alert rows. `cascivo create --example agent` scaffolds `agents ^0.35.0` and `@cloudflare/ai-chat ^0.12.4` (ai-chat 0.12.4 needs agents ≥0.35).
- Updated dependencies [ecd08b1]
- Updated dependencies [bf7693e]
  - @cascivo/tokens@1.4.0

## 0.1.0

### Minor Changes

- b6ee70b: `@cascivo/design`: `check()`, `see()` and `theme()` are implemented, and the package is no longer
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

- b6ee70b: `@cascivo/design`: a chosen look no longer counts against a page.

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

- b6ee70b: `@cascivo/design`: `catalogue()`, `plan()` and `init()` are implemented.

  - `catalogue()` lists eleven page archetypes (landing, pricing, dashboard, list, detail, settings,
    auth, onboarding, empty/error/404, article, checkout). Each names its layout, ordered slots with
    the registry components allowed in them, the empty/loading/error states to design, mobile and
    accessibility rules, and anti-patterns, in at most 1 KB.
  - `plan(brief, { format })` scores the brief against the catalogue and the registry by keyword
    (BM25, no model) and returns the archetype, its slots, up to eight components with the props
    that matter, and the brief words it could not place. Output is `.cv` text (default) or a
    ViewConfig, under 1.5k tokens, byte-identical for the same brief.
  - `init({ theme, force })` writes a `DESIGN.md` in Google's DESIGN.md format with the chosen
    theme's tokens and a list of banned AI tells. It never replaces an existing file without `force`.

  `cascivo design init` takes `--theme <name>` and `--force`.

- b6ee70b: Add the `@cascivo/design` package skeleton (deterministic UI planning and auditing for AI agents) and the `cascivo design <check|see|plan|init|theme>` command that calls it. Every function is a typed stub that throws `not implemented` until its module lands.
- 80d85d5: `cascivo design check` and `see` take `--storage-state <file>`, a Playwright storage state (cookies
  and localStorage) loaded into every browser context, so a page behind a login can be audited. The
  file is validated at the boundary and a bad one errors without printing cookie values. `check()`
  and `see()` take `storageState`, and the `design_check` MCP tool takes `storageState`.

  `npx cascivo design skill [--dir <skills-dir>] [--force]` writes the `cascivo-design` agent skill
  to `.claude/skills/` from a copy shipped in the `cascivo` package: offline and version-matched.

### Patch Changes

- f6d8cc6: `cascivo design check` scores token adherence by the share of measured values that are off-scale,
  per rule, instead of a hit count that reached zero at three. One finding per token rule now lists
  every distinct off-scale value with its count (eight in text output, all in `--json`), so one run
  shows everything. Computed `auto` margins (centring) and fluid sizes authored with `clamp()`,
  `min()`, `max()` or `calc()` over viewport or container units are no longer reported.
- f6d8cc6: The `CodeSnippet` copy button is at least 44px on a coarse pointer (it was 28px).
  `cascivo design check` no longer reports an uppercase label or caption as running text under
  `hierarchy/body-text`.
