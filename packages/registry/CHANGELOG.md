# @cascivo/registry

## 0.4.0

### Minor Changes

- 98e1d78: Parse ViewConfig, registry, CLI, and MCP payloads at untrusted boundaries with actionable path-specific errors. Wire validation into both JSON playgrounds, add registry index parsing, and reject malformed envelopes, unsafe URLs, excessive depth, and oversized node collections before they reach state.

## 0.3.0

### Minor Changes

- 9302aa3: Component manifests gain an optional `agent` section (`AgentMeta`) that maps agent actions onto
  existing props. `@cascivo/registry` validates it in `validateItem`/`parseItem`.

## 0.2.11

### Patch Changes

- db3f056: `@cascivo/react` is built with vite-plus 1.0. Its `dist/index.d.ts` now marks each declaration `export` where it is
  written, instead of listing all of them in one trailing `export { … }`. The exported names and
  their types are unchanged. Long component signatures, such as `DataTable`'s, now put one
  parameter on each line so the file stays easy to grep.

  The other packages listed here ship only a README change: the vite-plus 1.0 formatter removes
  a blank line in the header block.

## 0.2.10

### Patch Changes

- 2050fe5: The four packages that build with `vp pack` are minified too. These were not merely
  whitespace-heavy like the rest — they were never minified at all, shipping full identifiers
  and every comment, so they had the most to give:

  ```
  cascivo              36.0 → 25.0 KB gzip   (-31%)
  @cascivo/mcp         19.3 → 13.7           (-29%)
  @cascivo/registry     6.5 →  4.1           (-37%)
  @cascivo/vite-plugin  1.8 →  0.6           (-64%)
  ```

  That is 20.2 KB more, and 49 KB gzip off the published surface across the whole sweep.

  `vp pack` ignores `rollupOptions`, so these take the `--minify` flag in their build script
  rather than the shared rolldown option the other packages use. `scripts/build/minify.ts`
  documents both halves — a package that moves between the two build paths loses this silently
  otherwise.

  None of the four is browser payload, so this is install size rather than runtime cost. The
  reason to do it anyway is that the debuggability argument for leaving them readable does not
  hold: all four already publish sourcemaps with `sourcesContent` embedded, so a stack trace
  out of the minified CLI still resolves to the original TypeScript.

  Exercised after the change, not just built: `cascivo --help`, the MCP server answering
  `initialize` and `tools/list` over stdio (23 tools), both packages keeping their shebang and
  executable bit, and the `cold-adopter`, `npm-bootstrap`, `deps:smoke`, `scaffold-contract`
  and `pack:check` gates that run the packed CLI for real.

## 0.2.9

### Patch Changes

- a0bb1cf: Release every published package.

  This changeset names all twenty published packages so the next release cuts a version for each
  of them, including the four that no other pending changeset touches (`@cascivo/docs`,
  `@cascivo/docspack`, `@cascivo/eslint-plugin`, `@cascivo/vite-plugin`).

  The bump is `patch` everywhere; where another pending changeset asks for a `minor` or `major`,
  that higher bump still wins.

- f1c8292: Validate registry payloads at the network boundary, and refuse writes outside the project.

  `cascivo add` fetched a registry item and reached it with a bare `as RegistryItem`.
  Nothing between the socket and `writeFileSafe` checked a single field, and two of
  those unchecked fields decide where files land on disk:

  - **`files[].target`** is resolved with `resolve(cwd, target)` for template items.
    `resolve` walks out of the project without complaint, so a registry returning
    `{ "type": "template", "files": [{ "target": "../../.zshrc" }] }` wrote an
    arbitrary file on the machine running `cascivo add`. An absolute target
    (`/etc/cron.d/…`) worked the same way.
  - **`name`** feeds the output directory. `..` survived the `split('/').pop()`
    that was meant to flatten it, escaping the configured components directory.

  Both are reachable from any registry an adopter has configured, including a
  third-party namespace resolved through the cascivo.com directory.

  `validateItem` already existed and was thorough, but it was only ever reached from
  the `cascivo registry validate` authoring command — never on the install path — and
  it did not inspect `files[]` at all. It now checks each file entry and rejects a
  `name` or `target` that is absolute, drive-relative, UNC, or contains a `..`
  segment. The new `parseItem(raw, source)` is the throwing form the install path
  uses, and it names the registry URL in the error.

  Defense in depth: `resolveOutputPath` and `resolveTemplateTarget` now assert the
  resolved destination is inside the directory they are supposed to write into, so a
  future call site that bypasses the parser still cannot escape.

  The other network-JSON boundaries were unchecked the same way and are now parsed
  rather than asserted: the registry directory (a non-http `registryUrl` is dropped
  instead of becoming a fetch base), the audit contract, `eject`'s registry and token
  catalog, `search`'s namespace index, and the HTTP error-body message. Malformed
  input at each now produces an error naming the source instead of a `TypeError`
  somewhere downstream.

## 0.2.8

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

## 0.2.7

### Patch Changes

- 3fcf3f1: Bump every published package so the next release run publishes the whole set.

  The 0.17.0 bump landed on `main` but never reached npm: the release job's build
  died inside `changesets/action` with `Failed to spawn process: Resource
temporarily unavailable (os error 11)` — an `EAGAIN` write to that action's
  stdout pipe, not a build failure. This changeset re-cuts the whole set on top of
  the workflow fix, so every package publishes from a release that runs its build
  in a runner-owned step.

## 0.2.6

### Patch Changes

- 66b251d: Bump every published package so the next release run publishes the whole set.
  Packages that carried no substantive change of their own have fallen behind the
  rest of the workspace; this gives each of them a real new version so the
  published set stays in lockstep.

## 0.2.5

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

## 0.2.4

### Patch Changes

- 4172611: Bump every published package so the next release run publishes the whole set. The
  release drift gate had been failing on non-reproducible `regen` output (see PR #179),
  so packages carrying no substantive change of their own were left behind at versions
  older than the rest of the workspace. This changeset gives each of them a real new
  version, keeping the published set in lockstep.

## 0.2.3

### Patch Changes

- dfc24e4: Documentation updates
- db4fa0d: Docs

## 0.2.2

### Patch Changes

- 0b6b44e: Force a version bump across every published package to verify the changesets
  publish patch fix (see the release workflow fix in PR #168): several packages
  had been stuck re-publishing their already-released version on every release
  run and failing with a spurious E403, because the "already published" error
  detection missed pnpm's actual error shape. This changeset gives every
  package a real new version so the next release run exercises a genuine
  publish for all of them, not just the ones with substantive changes.

## 0.2.1

### Patch Changes

- 958fd6f: Every published package now exports `./package.json`, so
  `require.resolve('@cascivo/<pkg>/package.json')` resolves instead of throwing
  `ERR_PACKAGE_PATH_NOT_EXPORTED`. Previously only `@cascivo/react` exposed it, which
  tripped version probes, bundler plugins, and inspection tooling on the other packages.

## 0.2.0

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

## 0.1.12

### Patch Changes

- 6cb3327: Shadcn compat registry, llms-full.txt

## 0.1.11

### Patch Changes

- 810b8ba: Minor improvements

## 0.1.10

### Patch Changes

- 483e30a: Minor improvements

## 0.1.9

### Patch Changes

- e29ad6e: Re-release: publish the packages held back when the previous release run failed its generated-docs gate.

## 0.1.8

### Patch Changes

- b49e0ba: Fixed red flags.
- 6ee2f91: Experience fixes

## 0.1.7

### Patch Changes

- fc61671: Minor improvements

## 0.1.6

### Patch Changes

- 5bafdb6: Documentation pass (audit waves 4–5): package READMEs rewritten or corrected —
  `@cascivo/react` doc links now absolute (they dead-ended on npmjs.com),
  `@cascivo/registry` documents its real exports and consumers, and
  `@cascivo/themes` lists all 12 themes and import options. (The private
  render package's wrong ViewConfig example was also fixed.)

## 0.1.5

### Patch Changes

- bb3c77e: Templates and further improvements

## 0.1.4

### Patch Changes

- f0b5654: Fixes

## 0.1.3

### Patch Changes

- 2458391: Improvements
- 52c08b6: Improvements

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
