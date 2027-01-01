# @cascivo/docs

## 0.2.33

### Patch Changes

- 75409ba: `--cascivo-font-math` sets the font of formulas, `math` (the browser's own) by default. `Prose` sets `<math>` in it, at the weight of the text around it.

## 0.2.32

### Patch Changes

- 98e1d78: Add versioned A2UI v1.0 catalogs and a signal-driven renderer with mixed catalogs, composition checks, bidirectional function RPC, and bounded JSONL/SSE streaming. Add offline MCP catalog/validation tools and agent guidance while preserving A2UI v0.9. Document the remaining nested-async and regex conformance limits.
- 98e1d78: Add an Agent Skills metadata and progressive-disclosure gate, derive theme lists and counts from the canonical 15-theme set, and use the shared development warning in CodeSnippet. Make charts tests build their workspace dependencies and align synthetic pointer-capture stubs with jsdom 31 so the core and component drag suites run reliably.
- a2487f4: New guide "Anti-slop UI": one stack-neutral Markdown file to give to any coding agent so its pages stop looking generated, with the research behind it. Also served raw at `https://cascivo.com/anti-slop-ui.md`.

## 0.2.31

### Patch Changes

- bb9a80e: Dependencies moved to their latest stable versions (ESLint 10.17, typescript-eslint 8.76, signals-core 1.15 and in-range updates).

## 0.2.30

### Patch Changes

- 6f709df: Graphite theme (#377). New `graphite` and `graphite-dark` themes (`data-theme="graphite"` /
  `"graphite-dark"`): graphite surfaces, Inter, pill controls, a working-blue accent, neutral
  ink primary, and one lime spark. The spark is a new semantic token every theme defines,
  `--cascivo-color-spark` (plus `-fg` and `-edge`), equal to the accent outside graphite. It is
  read only by the new `Status status="new"` unread dot and the new `accent` variant of
  `Button` and `IconButton`. Both also gain a `glass` variant for floating chrome. The CLI and
  MCP theme lists accept the two new names.

## 0.2.29

### Patch Changes

- bd7dd05: Document the cascivo-tui idle poll interval and buffered frames (#373).
- bd7dd05: Document the cascivo-tui snapshot strictness and textarea edit API (#373).

## 0.2.28

### Patch Changes

- 775c32c: Document the cascivo-tui list and tree APIs for own loops from #366.
- 775c32c: Document the cascivo-tui runtime APIs from #366: `driver::Surface` / `Driver` for apps with their own widget tree, `ClickCounter`, cursor-shape writers, `suspend_terminal_with` hooks and snapshot formats over any `Buffer`.
- 775c32c: Document the cascivo-tui statusline gap and group-cap options, the textarea caret cell and submit key, and the one-node helpers for a host's own loop from #366.
- 82748d3: Document the cascivo-tui loop driver options from #370: `pass_ctrl_c`, `fixed_viewport`, `frame_hook`, `Cmd::suspend_map`, `inbox` / `run_with_inbox` and `ClickCounter::count_at`.
- 82748d3: Document the cascivo-tui tree row-state, shrinking-column and snapshot-layout APIs from #370.
- 82748d3: Document the cascivo-tui statusline and text field additions from #370.

## 0.2.27

### Patch Changes

- 9f69735: Document the cascivo-tui runtime APIs from #362: pre-routing hooks, click counts, frame pacing, raw host bytes, cursor shape, loop stats and the `TestApp` key encodings and snapshot formats.
- 9f69735: Document the cascivo-tui statusline, theme and text-field additions from #362, and how a host with its own event loop forwards paste, mouse and cursor to a widget.
- 9f69735: Document the cascivo-tui embedding APIs from #362: widgets as `Widget`, `Scroll::window`, the hit sink, `NavKeys`, directed folds, richer tree rows and focus-aware selection classes.

## 0.2.26

### Patch Changes

- 9b4f962: Document the new cascivo-tui APIs from #357: custom colour slots per depth and palette, `Cmd::Suspend`, the statusline and textarea additions, row painters, the windowed `tree_data` and hits for each row.

## 0.2.25

### Patch Changes

- 3db108d: Document the new cascivo-tui input, render, widget and text-entry APIs from #352.

## 0.2.24

### Patch Changes

- 2127a8e: Bundled registry snapshot now carries the current release version (1.13.0).

## 0.2.23

### Patch Changes

- c893cab: The bundled cascivo-blitz guide documents the native design tools: headless screenshots, the design audit and the `cascivo-blitz design check|see` command line.

## 0.2.22

### Patch Changes

- 6567f20: Recapture the bundled Pulse hero posters and screenshots: latency now reads as a warm heat ramp mixed from the theme's accent and destructive tokens (gradient bands, a glowing P99 tail, labelled breach windows and peak), and the KPI tiles fill their cards with full-bleed trends, low/peak readouts and objective rules.
- 6567f20: Recapture the bundled Pulse hero posters and screenshots: the example now draws every colour from the active theme (an ink ramp for data, the accent only on the latency SLO breach), so it matches the landing page in every theme.

## 0.2.21

### Patch Changes

- f84d572: Update the bundled `using-cascivo-server.md` guide: SSE fan-out on Cloudflare Workers with a Durable Object (the track-lite-htmx Worker as the worked example).

## 0.2.20

### Patch Changes

- 76944c6: Update the bundled `using-cascivo-web.md` guide: cascivo-web is released; document 404 pages, page front matter, sitemap options, `--no-clean` and Cloudflare Pages deploy.
- eaefb56: Update the bundled `using-cascivo-web.md` guide: `cascivo-web new --dynamic --target native|workers|containers`.

## 0.2.19

### Patch Changes

- 9f0d78d: Bundle the new `using-cascivo-blitz.md` guide (native HTML rendering with cascivo-blitz).
- 4e0caf8: Regenerate the bundled `using-cascivo-web.md` doc so its header matches registry v1.11.0.

## 0.2.18

### Patch Changes

- b470493: New guide `using-cascivo-html`: render agent-written `.cv` text into one static, branded cascivo
  HTML file with the Rust crate `cascivo-html` or its CLI. The AI rules and machine-mode guides now
  point to it for static pages.

## 0.2.17

### Patch Changes

- 64aa65f: The bundled `registry.json` copy reports the current registry version (it still said 1.8.0).
  The `@cascivo/app` type build retries `vp pack`'s intermittent abort however the abort is
  reported, so a release build no longer fails on it; the published types are unchanged.

## 0.2.16

### Patch Changes

- dafb2cc: The getting-started guide covers starting a project from a blueprint (`cascivo create --from`).
- dafb2cc: The machine-mode guide no longer says `@cascivo/render` is unpublished; an installed app imports `@cascivo/render/text`.
- dafb2cc: The getting-started guide covers `cascivo create --workspace` and the agent files every scaffold ships.
- dafb2cc: `cascivo add` copies each component's manifest (`<name>.meta.ts`) next to its source, and `cascivo update` brings it to components added before. The getting-started guide says so.

## 0.2.15

### Patch Changes

- 80edcc3: The bundled `registry.json` names the current 1.7.0 release; it still said 1.6.0.

## 0.2.14

### Patch Changes

- 57dc995: New guide, `recipe-social`. It covers sign-in with providers, connecting Bluesky, Mastodon,
  LinkedIn, Threads and Buffer, posting now or on a schedule, images, and keeping connections
  alive, plus `ShareMenu` for readers. Read it at `cascivo.com/docs/recipe-social.md` or with
  `npx @cascivo/docs guide recipe-social`; `llms.txt` links it. `cascivo create --help`, the MCP
  `create_app` description and the `@cascivo/app` README now describe the social example and
  its providers as they are, including Threads, images, Mastodon server limits and Bluesky
  display names.
- 57dc995: The bundled registry names the current version (1.6.0); it still said 1.5.0 after the last
  release.

## 0.2.13

### Patch Changes

- 60021d3: New guide: [Recipe: payments, billing and email on Cloudflare](https://cascivo.com/docs/recipe-payments.md)
  (`npx @cascivo/docs guide recipe-payments`). Stripe Checkout and its webhook, refunds and
  disputes, subscriptions with entitlement checks and failed-renewal reminders, and sending
  through Amazon SES or the Email Service binding with `sendEmail`, all from `@cascivo/app` on
  Workers. The email recipe now covers `sendEmail` and links to it.

## 0.2.12

### Patch Changes

- f4ff5ab: Machine mode — render a cascivo UI as a Markdown document.

  New package `@cascivo/text`: `toMarkdown(html)` for a server or agent process,
  `elementToMarkdown(element)` for a live DOM subtree (reading typed values, checked boxes and
  opened disclosures), and `<TextView>` from `@cascivo/text/react` to show a React tree as its
  own text — or `useLiveMarkdown(ref)`, the hook it is built on, to show a UI beside its text.
  `@cascivo/render/text` gains `viewToMarkdown(config)` for the JSON view format.

  The serializer reads the accessibility tree — semantic elements, ARIA roles and states,
  accessible names — because class names are build-time hashes that mean nothing. A chart
  therefore serializes to a Markdown table with no chart-specific code, since `@cascivo/charts`
  already renders that table for screen readers.

  cascivo.com's landing page carries a live demo of it: the document panel is the serializer
  running in the visitor's browser against the DOM of the UI panel beside it.

  `@cascivo/docs` and `@cascivo/docspack` bake `apps/site/public/` into what they publish, so
  the new guide and the refreshed registry reach an adopter only if they ship too.

  See `docs/MACHINE-MODE.md`.

## 0.2.11

### Patch Changes

- 65043b8: Email: a preview and a props table for every primitive, not just for the templates

  The email target shipped twenty-two components and documented three templates. React Email
  publishes a preview per component and it is the first place an adopter looks, so "which
  pieces can I use, and what does each one look like" had no answer here short of reading
  `src/components` — and an agent in that position hand-rolls a worse `<table>` rather than
  reaching for `Row`/`Column`.

  - **A primitive reference at `/docs/email/components`**, and the same content as one
    fetchable file at `/docs/email-primitives.md`. Every primitive gets its props, its
    defaults, and at least one worked example rendered as a real email document in four
    themes — the bytes an adopter would send, in an isolated iframe, not a screenshot.

  - **Both surfaces are generated, from one copy of everything.** The props come off the
    TypeScript interfaces, so a prop cannot be added without appearing in the table. The
    snippet under each frame is printed from the very element tree that produced the frame,
    so a documented call cannot describe something the picture above it did not render. A
    gallery of examples and a printer replace the usual two-copies-that-drift arrangement.

  - **`email:primitives:check` closes the gap that let this happen.** Email primitives carry
    no `.meta.ts`, so `meta-coverage` — the guard that stops a registry component shipping
    undocumented — never saw them. The new check is its analogue: a primitive exported from
    the package index and missing from the gallery, the reference or the previews fails the
    build.

  - **The home page's email band gains an "All primitives" frame** — one message built from
    nearly every primitive, in all twelve themes, so the section answers "what is in the box"
    as well as "what does it look like".

  - **Doc fixes found on the way.** `/docs/email` still claimed there is no `Markdown`
    component, which shipped in 0.3. `Heading` and `Style` had no summary at all. Four prop
    docstrings told adopters to put a rule in a `StyleBlock`, which is this package's own
    local import alias — the exported name is `Style`.

## 0.2.10

### Patch Changes

- a076a68: Editor: line numbers, the current-line highlight and the left gutter all survive a soft wrap

  Reported from an adopter running `CodeEditor` with `wrap` over markdown, and reproduced in
  Chromium against the shipped CSS: with soft wrap on, a single long line broke the whole left
  edge of the editor.

  - **Line numbers drifted one row per wrap.** The gutter was a separate column whose rows were
    one line box each, while the code column's rows grew with the text. A line that wrapped to two
    visual rows put `6` next to the continuation of line 5, and the last line got no number at all.
    The number and its line are now adjacent cells of **one CSS grid row**, so the row grows once
    and both grow with it — there is nothing left to keep in sync.
  - **The current-line highlight lit only the first visual row** of a wrapped line: it was
    positioned by `caretLine * 1lh` and was `1lh` tall. Under wrap it is now placed on the caret's
    grid row and takes that row's height, so it covers every visual row of the line. Not wrapping,
    where rows are uniform and large documents window to a slice, keeps the arithmetic.
  - **The gap between the border and the code could collapse to nothing.** It was padding on the
    gutter and on the highlight/edit layers, and a host reset — Tailwind Preflight's
    `* { padding: 0 }` is the one that hit — outranks `@layer cascivo.component`. The gutter's
    width is now a grid track, the gap after it a `column-gap`, and the textarea's alignment an
    `inset-inline-start`. A `padding: 0` reset can collapse none of the three, so the editing
    surface also cannot drift off the layer it is overlaid on.

  Two new override points come with it, both documented on `CodeEditor` and `Highlight`:
  `--cascivo-editor-gutter-width` (default: as wide as the widest line number) and
  `--cascivo-editor-gutter-gap`. Line numbers stay `aria-hidden` and unselectable, so they are
  neither announced nor copied with the code, and they now stay visible in forced-colors mode,
  where the highlight layer used to be hidden wholesale.

- ccab95a: Email: a button really does follow its cell now, and the preview can render your brand

  Two open items from the weeklyfoo newsletter's second report, both measured.

  - **`Column` and `Section` were defeating their own `align` attribute.** They stated
    alignment twice — as the `align` attribute and again as `text-align` in the style — and
    the two do different things. `align` on a cell is a legacy presentational hint that also
    moves _block-level_ children, which is what every button, card and alert here is; a plain
    `text-align` does not, and being the explicit declaration it won. So
    `<Column align="right">` full of a `Button` rendered hard left. The attribute is now the
    only statement of it. Measured in Chromium at all three alignments: `center` and `right`
    were both affected.

    `ButtonProps.align` claimed a button with no `align` follows its cell. Removing the old
    `'left'` default was only half of that, and the docstring shipped a release ahead of the
    behaviour — an adopter deleted their explicit props on the strength of it and their
    feedback row splayed again. It is true now, and the docstring says exactly when it is not
    (a cell aligned by hand with `style={{ textAlign }}`).

  - **The preview can render a brand palette.** `renderEmail`'s `theme` takes
    `EmailTheme | Palette` and the token docs call a `Palette` the way to rebrand, but the
    preview's dropdown only listed the shipped twelve — so the package's own answer to "how
    do I use my brand" was the one thing its preview could not express, and the byte gauge
    was wrong by whatever the palette costs (a measured 10% on a newsletter whose font stack
    is repeated 124 times).

    A template can now `export const theme`, beside `subject` and `previewProps`. It is the
    selected entry by default and resets on every template change, so a directory of
    differently-branded templates each renders right without anyone matching a global dropdown
    to a per-template design. `--theme <file>` adds shared palettes for a whole directory.

  - **`--allow <file>` and a template-level `export const allow`** merge into the conformance
    panel's allowlist, so a project that waives a slug in CI stops seeing a finding its own
    lint does not report.

  - **`className` on `Card` and `Text`**, the two elements the common responsive cases need a
    hook on — a panel that changes padding, a hero that changes size. The first cut gave
    classes to the layout primitives only.

  - **`Container` takes a `breakpoint`**, defaulting to its own width, so a design spec that
    names 620px and the markup can say the same number.

## 0.2.9

### Patch Changes

- fc01c42: Email: a publishable preview, responsive layout primitives, and `cascivo email lint`

  Reported by the weeklyfoo newsletter after migrating four templates.

  - **`@cascivo/email-preview` is published, with a bin.** `npx @cascivo/email-preview ./emails`
    serves a directory of templates — default export rendered, optional `subject` and
    `previewProps` named exports, hot reload through Vite. The recipe used to document
    `pnpm --filter @cascivo/email-preview dev`, which is a workspace filter and worked only
    inside this monorepo; everyone else got "No projects matched the filters" and wrote their
    own preview server. The package moves from `apps/` to `packages/` so it reaches the drift
    feed and the packaging gates like every other published package.
  - **`Container` is responsive by default** and **`Column` takes `stack`.** A 600px table
    will not lay out below its contents' min-content width, so `max-width: 100%` never
    prevented the sideways scroll every mobile reader was getting. Measured at 320px: 280px of
    overflow before, none after. Both halves are needed — a fluid container does nothing for a
    `Row` until its columns stack, which is why `stack` exists rather than being implied.
  - **`className` on the layout primitives, and a `Style` primitive.** A media query needs
    something to select and somewhere to live; `Style` blocks are hoisted into `<head>` and
    deduplicated. This replaces the `[style*='--flag']` attribute-selector workaround an
    adopter had to invent, which is worse supported than a plain class.
  - **`Button` no longer defaults `align` to `'left'`.** A button is its own table carrying its
    own `align`, so that default beat the `align` of any `Column` around it and
    `<Column align="right"><Button/></Column>` rendered hard left. With no attribute emitted it
    follows the cell, verified in a browser.
  - **`cascivo email lint <file...>`** runs the conformance check on rendered HTML, fetching
    and caching the Can I email matrix so every adopter stops writing the same twelve lines.
    Reads stdin with `-`, takes a local matrix with `--data`, exits non-zero only on a blocked
    finding.
  - A Playwright suite now asserts no shipped template scrolls sideways at 320/360/390/414,
    with a negative control proving the rule is what prevents it. Nothing caught this class of
    bug before: the conformance lint reads CSS feature support, not layout.
  - `@cascivo/docs` and `@cascivo/docspack` carry the rewritten email recipe — the preview
    command that now works outside this repo, the responsive rules, and `simulate()`, which
    was exported and useful but documented nowhere outside the `.d.ts`.

## 0.2.8

### Patch Changes

- 5da5a77: Ship #235's docs surface, and make `cascivo-docs <topic>` fall back to a guide

  #235 was released as `@cascivo/email` only, but two other published packages carry
  part of that change and neither was named in a changeset — so the work is merged and
  invisible to adopters, which is the failure mode `docs/RELEASING.md` calls a
  correctness property rather than a preference.

  Both packages build their payload from `apps/site/public/` at publish time, so a
  version bump is the only way their content moves:

  - **`@cascivo/docs`** copies that surface into `content/`. #235 added the
    `recipe-email` and `email-client-support` guides and gave `llms.txt` /
    `llms-full.txt` their first `@cascivo/email` section. Without a release,
    `npx @cascivo/docs guide recipe-email` still answers "no doc".
  - **`@cascivo/docspack`** reshapes the same surface into its `.llms/` chunks, so
    `docspack ask` indexes the email package only from a published version.

  `@cascivo/docs` also carries a CLI fix from #235: a bare topic now falls back to a
  guide of the same slug, and an unresolved topic suggests near matches instead of
  dead-ending. An adopter typed `cascivo-docs email` and got `no doc for "email"` while
  `guide recipe-email` sat right there.

  No API change in either package — the bump exists to move already-merged content.

## 0.2.7

### Patch Changes

- a0bb1cf: Release every published package.

  This changeset names all twenty published packages so the next release cuts a version for each
  of them, including the four that no other pending changeset touches (`@cascivo/docs`,
  `@cascivo/docspack`, `@cascivo/eslint-plugin`, `@cascivo/vite-plugin`).

  The bump is `patch` everywhere; where another pending changeset asks for a `minor` or `major`,
  that higher bump still wins.

## 0.2.6

### Patch Changes

- d009502: Fixes for the 2026-08-14 adopter report (a Vercel-style dashboard on Vite +
  React Router).

  ## New: the vocabulary types are importable on the prebuilt path

  `Status.status` and `Badge.variant` are typed `ToneInput`, and every layout
  `gap` is a `SpaceStep` — but those types live in `@cascivo/core`, which is a
  _transitive_ dependency on the prebuilt path that the docs tell you not to
  install. So the first thing a typed dashboard writes had no supported import.

  ```ts
  import type { Tone } from '@cascivo/react/types'

  const DEPLOY_TONE: Record<DeployState, Tone> = {
    ready: 'success',
    error: 'danger',
  }
  ```

  `@cascivo/react/types` exports `Tone`, `ToneAlias`, `ToneInput`, `Progress`,
  `ProgressAlias`, `ProgressInput`, `SpaceStep` and `RovingOrientation`. On the
  copy-paste path keep importing from `@cascivo/core`. **Do not** add
  `@cascivo/core` to a prebuilt app to reach these — it is transitive there.

  They ship from a subpath rather than the main entry for a mechanical reason:
  component sources already import those names from core, so re-exporting them
  from `@cascivo/react` makes the dts bundler emit `ToneInput as ToneInput$1`
  and every prop switches to the aliased name.

  ## The router guide is now published

  `docs/USING-WITH-A-ROUTER.md` existed and was referenced from `Link`, `Tabs`
  and `setLinkComponent`, but was never published — so those pointers 404'd.
  It is now at <https://cascivo.com/docs/using-with-a-router.md> and in
  `npx @cascivo/docs`, along with three other guides that were also unpublished:
  `testing`, `css-layers-pitfall` and `third-party-css` (the last two cited by
  `@cascivo/react`'s own README and by `cascivo audit`).

  `setLinkComponent` gains a React Router recipe — its `to` is required, so the
  disabled-item case needs a fallback:

  ```tsx
  setLinkComponent(({ href, ...rest }: LinkComponentProps) => <Link to={href ?? '#'} {...rest} />)
  ```

  ## Components
  - `PageHeader.title` and `.description` accept `ReactNode`, not just `string`,
    so a page title can carry a status badge or a linked domain.
  - `CodeSnippet` accepts children as an alias for `code`
    (`<CodeSnippet>npm i foo</CodeSnippet>`). It stays a string — the content is
    tokenized for highlighting and handed to the clipboard.
  - `BreadcrumbItem` and `DockItem` gain the `id` escape hatch the other
    link-shaped item types already had. `Dock` previously keyed on the array
    index.
  - `Sparkline`'s documented default was 80 while the code applied 120; the docs
    now say 120 and that it is **fixed-width**, correcting a dashboard-recipe
    claim that it shrinks to fit.
  - `Stat` and `Kpi` now document the choice between them: `<Stat card>` matches
    `Kpi`'s chrome but **not** its layout, so pick one per app.
  - `label` visibility is now stated per component. It renders on screen for most
    components and is an invisible accessible name for a few (`Sparkline`,
    `Spinner`, `Fab`, …); nothing said which, and `<Toggle label>` duplicating a
    settings row's own heading is what the ambiguity cost.

  ## Charts

  `@cascivo/charts/styles.css` is **not** required on a bundler build — the entry
  imports its own stylesheet. It is required with no bundler, and on an SSR setup
  that externalises dependencies, where the CSS-free `node` twin loads. Several
  docs still called it unconditionally required. Also documents 13 chart and flow
  prop defaults that no generated table had ever shown.

  ## CLI
  - `cascivo create` emits the app shell as its own `src/Shell.tsx` with a
    `children` slot, so adding a router means deleting `App.tsx` and
    `src/sections/` rather than re-deriving the shell wiring.
  - The scaffold no longer imports the ~273 kB aggregate `@cascivo/react/styles.css`;
    per-component CSS auto-includes and tree-shakes on a bundler. A generated app
    now emits **39.65 kB** of entry CSS (6.90 kB gzip).
  - `create` inside an existing workspace detects the package manager from the
    surrounding lock file instead of always reporting npm under `npx`.
  - The browser tab title is title-cased rather than the raw directory name.

- 00b74e9: Run the release train so the stranded 0.17.0 reaches npm and the recovery path
  gets exercised on a real release.

  No package source changed in this PR — the fixes are the Tag visual baselines
  and `release.yml`'s new `Publish any stranded versions` step. But `release.yml`
  only triggers on pushes that touch `.changeset/**`, so without a changeset
  merging it would not start a release at all, and the step meant to unstrand
  0.17.0 would sit unverified until some unrelated changeset happened to land.

  Bumping the whole published set matches the 2026-08-11 changeset it lands
  beside: npm is behind `main` on every package, not just the ones whose source
  moved, and a partial bump would leave the rest still disagreeing.

## 0.2.5

### Patch Changes

- 3fcf3f1: Bump every published package so the next release run publishes the whole set.

  The 0.17.0 bump landed on `main` but never reached npm: the release job's build
  died inside `changesets/action` with `Failed to spawn process: Resource
temporarily unavailable (os error 11)` — an `EAGAIN` write to that action's
  stdout pipe, not a build failure. This changeset re-cuts the whole set on top of
  the workflow fix, so every package publishes from a release that runs its build
  in a runner-owned step.

## 0.2.4

### Patch Changes

- 66b251d: Bump every published package so the next release run publishes the whole set.
  Packages that carried no substantive change of their own have fallen behind the
  rest of the workspace; this gives each of them a real new version so the
  published set stays in lockstep.

## 0.2.3

### Patch Changes

- 97da94e: Repair the two CI gates failing on `main`, and refresh the generated registry artifacts.

  No package's runtime code changes here — every bump in this release is version-only.

  **`drift`** — `clientJs` reached the component manifests, but the 103 generated
  per-component files under `apps/site/public/r/` came from a branch cut before it, so merging
  the two left every one of them a field short. Regenerated; no other artifact moved.

  **`verify`** — `isolated:check`, the canary that type-checks packed tarballs in a strict,
  non-hoisted consumer workspace, was dying in `pnpm install` rather than in the type check it
  exists to run:

  ```
  ERR_PNPM_NO_MATCHING_VERSION  No matching version found for
  @cascivo/core@^0.15.0 while fetching it from https://registry.npmjs.org/
  ```

  `pnpm pack` rewrites `workspace:^` to `^<version>`, so the packed `@cascivo/react` asked the
  registry for a version that does not exist until release day — the fixture broke on every
  version bump that landed ahead of a publish, which is exactly what happened. Every
  inter-cascivo edge is now pinned to the tarball built from the commit under test, via
  `overrides` in the fixture's `pnpm-workspace.yaml`. The location matters: pnpm 10+ no longer
  reads the `pnpm` field from `package.json` and only warns about it, so the `pnpm.overrides`
  spelling silently does nothing.

  That also closes a quieter hole. Even when the versions did resolve, the fixture type-checked
  the freshly-built `@cascivo/react` against the last **published** `@cascivo/core` rather than
  the one just built — a mix, not the build under test.

  A new guard fails the fixture if any `@cascivo/*` dependency falls outside its `PACKAGES`
  list, since such an edge would slip back to registry resolution unnoticed — the silent-skip
  failure mode a canary must never have.

## 0.2.2

### Patch Changes

- 4172611: Bump every published package so the next release run publishes the whole set. The
  release drift gate had been failing on non-reproducible `regen` output (see PR #179),
  so packages carrying no substantive change of their own were left behind at versions
  older than the rest of the workspace. This changeset gives each of them a real new
  version, keeping the published set in lockstep.

## 0.2.1

### Patch Changes

- dfc24e4: Documentation updates
- db4fa0d: Docs

## 0.2.0

### Minor Changes

- 5c55ba7: Ship the entire docs surface as an npm package so it's reachable with no website.

  - **New package `@cascivo/docs`** bundles the complete generated documentation — `llms.txt`, `llms-full.txt`, per-component `llms/*.md`, `context/*`, the concept guides, `registry.json`, the token/icon catalogs, and a `versions.json` snapshot. Use it with **no install**: `npx -y @cascivo/docs` prints the index, `npx @cascivo/docs <component>` one reference, `npx @cascivo/docs guide <slug>` a guide, `npx @cascivo/docs --full` the whole library, `--list`/`--dir` to enumerate/grep. It reaches an adopter through the npm registry — the one channel proven to work when `npmjs.com` and `cascivo.com` are 403'd, proxied, or offline. Raw-tarball and installed (`exports`-map) consumption are supported too.
  - **`@cascivo/mcp` gains `list_guides` and `get_guide`** — the concept guides (getting-started, theming, troubleshooting, …) are reachable through MCP for the first time, resolved offline-first (monorepo → `@cascivo/docs` → bundled → network). The MCP server now depends on `@cascivo/docs`.
  - The offline docs channel is now referenced from every package README, the `dist/index.d.ts` quickstart, `llms.txt`, GETTING-STARTED, and TROUBLESHOOTING, enforced by a new `docs-package-refs` guard in `pnpm meta:check`.
