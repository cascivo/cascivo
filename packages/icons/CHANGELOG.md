# @cascivo/icons

## 1.1.2

### Patch Changes

- 8afc626: One icon now costs one icon. Every `createIcon(...)` call is marked `/* @__PURE__ */`, so
  `import { Check } from '@cascivo/icons'` bundles to about 0.4 KB gzip instead of the whole
  set (37 KB). The `@cascivo/icons/icons/<Name>` subpath entries define their icon inline and
  no longer import a shared chunk of every icon (3.1 KB → 0.45 KB gzip).

## 1.1.1

### Patch Changes

- db3f056: `@cascivo/react` is built with vite-plus 1.0. Its `dist/index.d.ts` now marks each declaration `export` where it is
  written, instead of listing all of them in one trailing `export { … }`. The exported names and
  their types are unchanged. Long component signatures, such as `DataTable`'s, now put one
  parameter on each line so the file stays easy to grep.

  The other packages listed here ship only a README change: the vite-plus 1.0 formatter removes
  a blank line in the header block.

## 1.1.0

### Minor Changes

- a8292df: Act on the 2026-08-31 deploy-console experience report — a collapsible rail that
  was broken end to end, plus fourteen smaller API and docs fixes.

  **The rail.** `AppShell` and `SideNav` fought over the nav column and `AppShell`
  won. `AppShell` pinned its inner wrapper to `--cascivo-shell-aside-inline-size` and
  stretched the nav back out with `flex: 1 1 auto`, so collapsing to the rail shrank
  the items to icons and left the column at its full width — measured 288px → 288px.
  `AppShellProps`' own docblock promised the two "compose on different axes and never
  fight". The column now follows the nav's `data-state` via `:has()`, full-hide still
  takes precedence over the rail width, and the composition is asserted in a real
  browser by `computed:check`.

  Two defects rode on top of it. Controlling `SideNav.collapsed` — the only workaround
  while the rail was broken — emitted `Cannot update a component while rendering a
different component` on every collapse, with signals or with `useState`, because the
  prop was mirrored into a signal during render. The rail state is read only during
  render, so it now reads the prop directly and the write is gone. And group headings
  kept painting on the 4rem rail, clipped mid-word; they are now hidden there (still
  in the a11y tree) and legible again on hover-expand.

  `SideNav.header` and `SideNav.footer` accept `({ collapsed }) => node`, so a team
  switcher or a "New project" button can shrink to a rail icon — the thing that forced
  the controlled-collapse workaround in the first place.

  **Diagnosability.** The published bundles keep function and class names, so React
  names cascivo components in its warnings instead of `x`. 88.5 KB → 90.5 KB gzip
  across the whole react tree.

  **Linting.** `@cascivo/eslint-config` now ships an oxlint fragment at
  `@cascivo/eslint-config/oxlintrc.json`. `pnpm create vite --template react-ts`
  scaffolds oxlint, not ESLint, and it reports the mandatory `signal.value = next`
  idiom as `react(immutability)` — the documented remedy was ESLint-only and did not
  apply to the most common way to start a project.

  **API.**

  - `FlexItem` (`size`, `basis`, `truncate`) — the counterpart to `GridItem`. Every raw
    `style={}` escape in the reported app was a missing flex item prop.
  - `DataListItem` is a component. The pair shape is now `DataListEntry`;
    `DataListItem` stays as a deprecated type alias so existing annotations compile.
  - `LogLine.timestamp` renders in its own dimmed, column-aligned gutter, excluded from
    the built-in search and from the copy button. Formatting a clock into `text` made
    `08:59` match every line.
  - `SegmentedControl` accepts `ariaLabel` / `label`, like the rest of the catalog.
  - `AreaChart`/`LineChart` thread the `x` accessor's return type into `format`, so a
    `Date` series gets `format: (value: Date) => string` with no `instanceof` guard.
  - `@cascivo/icons` exports the familiar names from other sets — `Rocket`,
    `LayoutDashboard`, `MagnifyingGlass`, `Gear`, `Bolt` and ~35 more — as real
    exports, minus the five that would collide with a component, chart or icon.
  - `cascivo init` / `cascivo add` pin exact versions, in each package manager's own
    spelling of the flag.

  **Docs.** `Search.ariaLabel` no longer claims `label` is visible (on `Search` both
  names are invisible; they differ in mechanism). Every framed chart documents that
  `height` tracks its container. `@cascivo/react`'s `.d.ts` carries `@cascivo/core`'s
  docblocks for the 56 names it re-exports, so it stays grep-complete on the path where
  `node_modules/@cascivo/core` does not exist. The react↔icons collision list is
  generated into `RECIPE-DASHBOARD.md` and enforced. Getting-started opens with the
  docspack index rather than a 2,000-line linear read.

## 1.0.1

### Patch Changes

- 2050fe5: The remaining browser packages get the same output minification `@cascivo/react` just did —
  their chunks shipped mangled but with every newline and indent intact.

  ```
  charts   39.8 → 32.5 KB gzip
  icons    39.5 → 38.2
  editor   12.0 → 10.4
  flow      9.0 →  7.7
  core      7.6 →  6.7
  i18n      6.2 →  5.8
  ai        1.6 →  1.3
  storage   0.5 →  0.4
  ```

  With `@cascivo/react`'s 15.6 KB that is 28.8 KB gzip off the published surface, from build
  configuration alone.

  The setting lives in one place now (`scripts/build/minify.ts`) rather than as a boolean in
  each config, because two things about it are easy to get wrong: `build.minify: true` is
  already the default and does not reach codegen, and `vp pack` ignores `rollupOptions`
  entirely. The packages on the `vp pack` path take `vp pack --minify` in their build script
  instead.

  **Fixed on the way, and the more important half of this change:** removing the whitespace
  broke three separate directive scanners that all assumed `'use client'` would be alone on a
  line. The single-entry CSS plugin then spliced `import './charts.css';` _ahead_ of the
  directive in charts, editor, flow and ai — and a `'use client'` that is not a module's first
  statement is not a directive, so those four silently stopped being client modules. The RSC
  guard that exists to catch exactly this had the same line-based assumption, concluded nothing
  in the library was a client module, and passed with nothing left to check.

  All three now scan the code as a string (`scripts/lib/directives.ts`, unit-tested), and
  `rsc-boundary` gained the counter-assertion that would have caught it: that it still
  recognises client modules at all.

## 1.0.0

### Major Changes

- f1c8292: Join the `1.x` line.

  These four carry **no breaking change**. The major is the version-alignment decision recorded
  in [`docs/UPGRADING.md`](../docs/UPGRADING.md#which-packages-are-covered): the packages an
  application depends on at runtime move to `1.x` together, so `@cascivo/*` reads as one system
  in a lockfile instead of the `0.0.4`–`0.18.0` spread an adopter called out in the 2026-07 pair
  report ("everything is pre-1.0 and versions don't align").

  The lockstep family — `core`, `react`, `charts`, `editor`, `flow`, `i18n`, `storage`, `ai` —
  reaches `1.0.0` through the changeset that removes the deprecated surfaces, and the
  `fixed` group in `.changeset/config.json` keeps them on one version.

  Tooling packages stay on `0.x` and say so: `@cascivo/mcp`, `@cascivo/registry`,
  `@cascivo/docs`, `@cascivo/docspack`, `@cascivo/eslint-config`, `@cascivo/eslint-plugin`,
  `@cascivo/vite-plugin` and `@cascivo/platform`. `@cascivo/platform` in particular is an early
  experiment in platform-idiomatic geometry and motion; a 1.0 promise would be wrong for it.

  Upgrading from the last `0.x` of any of these four is a no-op beyond the version number.

### Patch Changes

- a0bb1cf: Release every published package.

  This changeset names all twenty published packages so the next release cuts a version for each
  of them, including the four that no other pending changeset touches (`@cascivo/docs`,
  `@cascivo/docspack`, `@cascivo/eslint-plugin`, `@cascivo/vite-plugin`).

  The bump is `patch` everywhere; where another pending changeset asks for a `minor` or `major`,
  that higher bump still wins.

## 0.3.10

### Patch Changes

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

## 0.3.9

### Patch Changes

- 3fcf3f1: Bump every published package so the next release run publishes the whole set.

  The 0.17.0 bump landed on `main` but never reached npm: the release job's build
  died inside `changesets/action` with `Failed to spawn process: Resource
temporarily unavailable (os error 11)` — an `EAGAIN` write to that action's
  stdout pipe, not a build failure. This changeset re-cuts the whole set on top of
  the workflow fix, so every package publishes from a release that runs its build
  in a runner-owned step.

## 0.3.8

### Patch Changes

- 66b251d: Bump every published package so the next release run publishes the whole set.
  Packages that carried no substantive change of their own have fallen behind the
  rest of the workspace; this gives each of them a real new version so the
  published set stays in lockstep.

## 0.3.7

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

## 0.3.6

### Patch Changes

- 3ec6aaf: Minor fixes

## 0.3.5

### Patch Changes

- 4172611: Bump every published package so the next release run publishes the whole set. The
  release drift gate had been failing on non-reproducible `regen` output (see PR #179),
  so packages carrying no substantive change of their own were left behind at versions
  older than the rest of the workspace. This changeset gives each of them a real new
  version, keeping the published set in lockstep.

## 0.3.4

### Patch Changes

- dfc24e4: Documentation updates
- db4fa0d: Docs

## 0.3.3

### Patch Changes

- 5c55ba7: Make the prebuilt path impossible to ship grayscale, and put the quickstart where offline/AI adopters actually read it.

  - `@cascivo/react/styles.css` now bundles the design tokens **and** the light & dark themes, not just component structure. Importing that one file yields a fully-colored app — no separate `@cascivo/themes` import required for the no-bundler path. (Size grows ~30 KB to ~305 KB / ~40 KB gzip; the other 10 themes stay opt-in via `@cascivo/themes`.)
  - `@cascivo/themes` is now a real **dependency** of `@cascivo/react`, so it installs automatically. You still import its CSS once on the bundler path (per-component CSS + one theme import), but there is no second `pnpm add` and no pnpm phantom-dependency error.
  - `ThemeProvider` emits a one-time **dev-mode** `console.warn` when it sets a `data-theme` for which no `--cascivo-color-*` token resolves — i.e. you forgot the theme CSS import and every component would render grayscale. The message names the exact fix. Production is unaffected (dead-code-eliminated).
  - The published `dist/index.d.ts` now opens with a quickstart banner (themes import, the sibling `@cascivo/charts`/`@cascivo/icons` packages, the `useSignals()` rule, and the offline `npx @cascivo/docs` docs channel) — the declaration file is the primary documentation for adopters who can't reach npmjs.com or cascivo.com.
  - Package descriptions cross-reference the family and the offline docs package.

## 0.3.2

### Patch Changes

- 0b6b44e: Force a version bump across every published package to verify the changesets
  publish patch fix (see the release workflow fix in PR #168): several packages
  had been stuck re-publishing their already-released version on every release
  run and failing with a spurious E403, because the "already published" error
  detection missed pnpm's actual error shape. This changeset gives every
  package a real new version so the next release run exercises a genuine
  publish for all of them, not just the ones with substantive changes.

## 0.3.1

### Patch Changes

- 958fd6f: Every published package now exports `./package.json`, so
  `require.resolve('@cascivo/<pkg>/package.json')` resolves instead of throwing
  `ERR_PACKAGE_PATH_NOT_EXPORTED`. Previously only `@cascivo/react` exposed it, which
  tripped version probes, bundler plugins, and inspection tooling on the other packages.

## 0.3.0

### Minor Changes

- 2945720: Adopter-friction fixes (TanStack Start / Vite SSR report):

  - **vite-plugin:** new `cascivoSsr()` plugin sets `ssr.noExternal` for every
    `@cascivo/*` package, so Vite SSR / TanStack Start / workerd no longer throw
    `Unknown file extension ".css"`. See docs/USING-WITH-VITE-SSR.md.
  - **registry:** page blocks are now projected into `/r/<name>.json` and
    `/r/shadcn/block-<name>.json` (was: components only), so blocks install via the
    shadcn CLI and appear in every machine-readable surface.
  - **mcp:** new `search_icons` tool resolves an icon by intent or foreign name
    (LayoutDashboard→Dashboard, Rocket→Spaceship), backed by the icon catalog.
  - **icons:** added `GitBranch`/`GitCommit`/`GitMerge`/`GitPullRequest`, plus an
    alias layer so familiar Lucide/Radix names resolve to the cascivo export
    (surfaced as an `aliases` field in icons.catalog.json).
  - **charts:** area-chart solid-fill opacity is now the `--cascivo-chart-fill-opacity`
    token (default 0.25), raised on dark themes so fills keep their hue instead of
    muddying into the dark surface.
  - **themes:** new `--cascivo-chart-fill-opacity` token (0.4 on dark-surface themes,
    0.25 elsewhere).

## 0.2.8

### Patch Changes

- 810b8ba: Minor improvements

## 0.2.7

### Patch Changes

- 483e30a: Minor improvements

## 0.2.6

### Patch Changes

- e29ad6e: Re-release: publish the packages held back when the previous release run failed its generated-docs gate.

## 0.2.5

### Patch Changes

- b49e0ba: Fixed red flags.
- 6ee2f91: Experience fixes

## 0.2.4

### Patch Changes

- fc61671: Minor improvements

## 0.2.3

### Patch Changes

- bb3c77e: Templates and further improvements

## 0.2.2

### Patch Changes

- f0b5654: Fixes

## 0.2.1

### Patch Changes

- 2458391: Improvements
- 52c08b6: Improvements

## 0.2.0

### Minor Changes

- 14f118e: Expand the icon catalog from 60 to ~440 icons by adopting the full chromicons
  set (MIT, stroked 24×24 — the same family as the existing Feather-derived
  icons), generated from vendored SVG source via `scripts/icons/generate.mjs`.
  Purely additive: no existing icon name, signature, or geometry changes;
  collisions resolve in favor of the existing export. A new `icons.catalog.json`
  manifest (name, keywords, category) powers the searchable `/icons` docs gallery.

### Patch Changes

- 14f118e: More Icons

## 0.1.2

### Patch Changes

- fa55081: SideNav improvements

## 0.1.1

### Patch Changes

- 72d0086: New location

## 0.1.0

### Minor Changes

- b23575c: Initial public release of the cascivo design system. Includes:
  - `@cascivo/core` — signal/FSM runtime (Preact Signals integration)
  - `@cascivo/tokens` — CSS design tokens (primitive → semantic → component)
  - `@cascivo/themes` — light, dark, and warm first-party themes
  - `@cascivo/icons` — SVG icon component set
  - `@cascivo/i18n` — signal-driven locale store with typed catalogs
  - `@cascivo/storage` — persisted signals over localStorage/IndexedDB
  - `@cascivo/react` — prebuilt npm distribution of all components
  - `@cascivo/mcp` — MCP server exposing the component registry to AI agents
  - `@cascivo/registry` — component registry runtime (CLI dependency)
  - `cascivo` — CLI for `npx cascivo init / add / list / update`
