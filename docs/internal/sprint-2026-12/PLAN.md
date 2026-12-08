# Sprint 2026-12: implementation plan

Source: [FINDINGS.md](./FINDINGS.md). There are six workstreams, each with its own set of files,
so they can run in parallel sessions without merge conflicts. Each one works on its own branch
off `main` and ends with `pnpm ready` green. Any workstream that touches a **published**
package also runs `pnpm isolated:check && pnpm pack:check` and adds a changeset. Excluded:
breaking API changes, publishing, and anything that needs secrets.

Shared files: `registry.json`, llms, `packages/cli/cmdspec.json`, `packages/mcp/README.md`,
`packages/react/src/index.ts` and other generated outputs change only through `pnpm regen`. Whoever merges second re-runs `pnpm regen` instead of hand-merging generated
files. The root `package.json` belongs to WS5 alone.

## WS1: CLI and MCP agent ergonomics (model: opus)

Scope: `packages/cli/src/**` (tests live in `src/commands/*.test.ts`, including
`registry.test.ts` and its `__out__` path), `packages/cli/test/fixtures/**`, `packages/mcp/src/**`, `packages/mcp/readme.body.md`,
`scripts/llms/generate.ts`. Not in scope: either package's `package.json` or `vite.config.ts`
(WS5).

1. **A1 + X2:** honour `--dry-run` on the bare-name path. Print "would write" with no fs writes
   and no lock, skip the peer and theme side effects, exit 0. Add a regression test in
   `add.test.ts`.
2. **A6:** for an unknown name, `add` exits 1 with nearest-name suggestions (reuse the
   Levenshtein helper if one exists). MCP `get_component` not-found lists the suggestions too.
   Tests on both sides.
3. **A10:** derive the `list_components` category enum from the registry categories. Test:
   `category:'layout'` returns 27 entries.
4. **A2 + A4:** at the tool layer only, `list_components` and `search_components` return slim
   rows (`name, category, type, description, aliases`) by default, and `verbose:true` returns
   the full manifests. Exported helpers (`listComponents`, the `registry.test.ts` pins) stay
   unchanged. Rank search results name > alias > tag > description with word-boundary matching.
   Size assertions: `list_components {}` < 60KB, "date" < 5KB. Document the change in the
   README and a changeset (minor; the old default was unusable at 316k tokens).
5. **A3:** rewrite the `select.ts` scorer: tokenise with stopwords, weight name/alias/tags,
   drop the −3 `whenNotToUse` penalty and use it only as a tiebreak. Add golden queries to
   `select.test.ts` (date range → DateRangePicker, toggle switch → Toggle, sortable paginated
   table → DataTable, toast after save → Toast), keeping the existing pins.
6. **A5 (additive):** when `get_tokens` and `get_variant_matrix` get no filter, they accept
   `summary:true`, which returns the group index. The defaults stay the same.
7. **A9 + X1 + X3:** in MCP tool descriptions, change "cascade" to "cascivo". Accept
   `CASCIVO_REGISTRIES` and fall back to `CASCADE_REGISTRIES`. `registry build` defaults to
   `cascivo-registry.json` and falls back to the old file name, matching the help text and
   `template-init`. Keep the `cascade-mcp` bin alias. Then `pnpm regen` (cmdspec).
8. **A7:** add a TTL/ETag disk cache (reads go through `parseRegistry` as `unknown`, never `as`) for read-only commands (`list`, `search`, `view`);
   `add`/`update` stay network-fresh. Add `--json` to `list` and `search`, and truncate the
   `list` description column to the terminal width. Tests for the cache TTL and the JSON
   parse.
9. **A8:** give the two block counts in `generate.ts` distinct labels (page blocks vs block
   components), then `pnpm regen` and `pnpm llms:check`.

Hand the CLI flag changes (A7, A9) to WS4 for `apps/site/src/pages/CliPage.tsx`.

Acceptance: `vp run cascivo#test`, `vp run @cascivo/mcp#test`, `pnpm llms:check`,
`pnpm ready`, `pnpm isolated:check`, `pnpm pack:check`.

## WS2: Bundle efficiency (model: opus)

Scope: `packages/icons/**`, `scripts/icons/**`, `packages/i18n/**`,
`packages/charts/src/**`, `scripts/build/minify.ts`, `scripts/quality/bundle-check.ts`, and a
new `scripts/checks/single-import-size.test.ts`. Not in scope: `packages/components/**`
(WS3).

1. **B4 first:** add a single-import size gate (rolldown, react and signals external),
   modelled on `sparkline-subpath-size.test.ts`. Fixtures: `Button` from `@cascivo/react`,
   `Check` from the `@cascivo/icons` barrel and subpath, `LineChart`, `Spinner`. Record the
   current numbers and make the icons budget fail until step 2 lands.
2. **B1 + X1:** have the icon generator emit `/* @__PURE__ */` on every `createIcon(...)`, and
   make the subpath build stop sharing the 13KB chunk (preserve modules or a per-icon entry).
   Confirm the minifier keeps module-scope annotations. Target: barrel import ≤ 1KB gz,
   subpath ≤ 1KB gz.
3. **X2 + X3:** correct the false "tree-shakeable" claims (`vite.icons.config.ts` comment,
   package description, `bundle-check.ts` note) and the stale `minify.ts` header comment once
   step 2 makes them true or not.
4. **B2:** split the i18n built-in catalogue. Each component namespace becomes its own module,
   with `t()`/`builtin.<component>` lookups resolving through per-namespace exports and the
   public API unchanged. `de` stays auto-registered (`builtin.ts:6` promises it ships
   first-party, so making it opt-in would be breaking), but it should be split per namespace
   the same way. If the split can't keep `t(builtin.x.y)` call sites unchanged, stop and file
   the component-side change for after WS3 merges. WS2 owns `packages/i18n/src/format.ts`, and
   any new subpath alias lines in `apps/site/vite.config.ts`,
   `apps/storybook/.storybook/main.ts` and `apps/examples/*/vite.config.ts`. Target: Spinner
   ≤ 2KB gz. Gates: `i18n:check`, `ssr:check`, `rsc:check`.
5. **B3 (optional, last):** load ChartFrame's toolbox and export (PNG/SVG, zoom) with a lazy
   `import()` only if the charts `'use client'` banner and `rsc:check` stay green. Otherwise
   skip it and note why.

Acceptance: the new size test (WS5 wires it into a root script, or it joins the
`sparkline:size:check` file list), `pnpm audit:bundle`, `pnpm ready`, `pnpm isolated:check`,
`pnpm pack:check`, changesets for icons, i18n and charts.

## WS3: Component correctness and API consistency (model: opus)

Scope: `packages/components/src/**` (TSX, meta, tests), `packages/core/src/machine.ts` and
its test, `scripts/checks/render-phase-mirror.test.ts`, `scripts/checks/vocabulary.test.ts`,
`docs/AI-RULES.md` (vocabulary rows only). Not in scope: `packages/components/vite.config.ts`
(WS5).

1. **B7:** widen the render-phase mirror regex (any indent, multi-line `if`, `forwardRef`
   bodies) and add failing fixtures. Port `password-input`, `editable` and `otp-input` to
   `useControllableSignal`; `color-picker` stays exempt with a comment.
2. **B6:** make `useMachine` return a stable `send` (ref-backed), with a test that rerenders
   and checks identity.
3. **B5:** have calendar, date-range-picker and number-input use the cached formatter
   factories from `packages/i18n/src/format.ts` (read-only for WS3; WS2 owns it). Test that the formatter identity holds across
   rerenders.
4. **B9 (additive):** add `onOpenChange(open)` to Modal, Sheet, HeaderPanel and AlertDialog
   while keeping `onClose`/`onConfirm`/`onCancel`. `open` is read in effects, so it stays
   `useEffectPropSignal`. Add `defaultOpen` only where it is clean.
   Update meta and tests.
5. **B10 (additive):** add `defaultValue` via `useControllableSignal` to 7 components
   (editable, otp-input, rating-group, reorder-list, segmented-control, tags-input,
   wheel-picker) and `defaultChecked` to swap (matching Toggle), with meta defaults and a test each.
6. **B11:** Alert and Toast accept `ToneInput` through `normalizeTone`, keeping
   `destructive`. This reverses the deliberate "not `ToneInput`" note at `alert.tsx:11` and
   `toast.tsx:23`, so update those comments and the AI-RULES tone table, and extend
   `TONE_COMPONENTS`. ProgressBar and InlineLoading `status` is the `Progress` vocabulary: cover
   it with `PROGRESS_COMPONENTS` instead, not `normalizeTone`.
7. `pnpm regen`, then run the 320/360/390/414 sweep for any components whose markup changed.

Acceptance: `vp run @cascivo/components#test`, `vp run @cascivo/core#test`, `pnpm meta:check`,
`pnpm api:check`, `pnpm ready`, `pnpm isolated:check`, `pnpm pack:check` (react and core),
changesets.

## WS4: Docs site overview and weight (model: opus)

Scope: `apps/site/**`, `packages/search/**`, `scripts/quality/landing-links.ts`.

1. **C1 + X1:** `router.ts` skips interception for paths with a file extension, modifier or
   middle clicks, and `defaultPrevented`. Add a new `router.test.ts`.
2. **C8:** fix the broken links (WhyCascadePage, `guides/data.ts:283`, AiPage `/llms/` and
   `/view.v1.json`). Make `links:check` resolve every href against the real route table and
   the dist files, and scan all of `src/`, not just `src/marketing`.
3. **C2:** prerender every `DOCS_ROUTES` key (head and body), and add a check that every
   sitemap `<loc>` has a dist file.
4. **C4 + C5 + X2:** at build time, generate (a) a slim nav and search JSON (~14KB gz) and
   (b) one JSON per component, which ComponentPage fetches and parses as `unknown` through a
   validator, never cast. Lazy-load the 30+ docs pages in `DocsApp.tsx`. Add a size gate:
   docs route ≤ 300KB gz, and the registry emitted at most once. Expected saving: about 250KB
   gz per docs route and 255KB when search opens.
5. **C3:** index `DOCS_ROUTES`, the guides and the blog. The dialog ranks through
   `SearchIndex.search()` (exact, then prefix, then fuzzy), leaving CommandMenu's `fuzzyMatch`
   untouched (it is pinned by tests). Tests: "button" → Button first, "troubleshooting" → its
   guide.
6. **C7:** add a "For agents and other surfaces" block to ComponentPage (contractTier,
   anatomy, clientJs, the `/llms/<name>.md` link, `cv-*` contract, elements) plus the
   apgPattern, reducedMotion and forcedColors a11y fields. Group the sidebar "Explore" list and
   add the Rust guides.
7. **C6 (if time is left):** add demos for the 16 plain components without a preview, plus a
   test that every registry entry has a demo or an explicit exemption.

Also update `CliPage.tsx` for WS1's new flags once WS1 merges. `packages/search` has no
test script, so its tests go under `apps/site`, or WS5 adds the script.

Acceptance: `vp run @cascivo/site#build`, `pnpm links:check` (not part of `ready`; run it
explicitly), `pnpm docs-routes:check`, the new
size and sitemap checks, `pnpm site-layer-order:check`, `pnpm ready`.

## WS5: Build, test and CI speed (model: sonnet; opus for step 4)

Scope: root `package.json`, a new `scripts/ready.mjs`, `.github/workflows/ci.yml` (and `axe`,
`a11y-at`, `evals` only for caching), `packages/components/vite.config.ts`, and the
per-package `vite.config.ts`/`package.json` build scripts for docs, cli, mcp, astro,
`apps/examples/ghost-theme`, `apps/examples/react-next`, `apps/storybook`, `apps/bench/agent`.
This includes `packages/cli/scripts/copy-skill.mjs` and the shebang step,
`packages/mcp/scripts/postbuild.mjs`, and the test-output paths in the registry and
bench-agent tests (the cli `__out__` belongs to WS1). WS5 also wires the new root scripts
that WS2 and WS4 add as size and sitemap gates.

1. **D1:** stop the build tasks from reading their own outputs (emit the cli shebang via a
   bundler banner, write generated files outside the declared inputs, or exclude them with
   `cache.input`), and declare `env` passthrough so astro no longer misses on `OLDPWD`.
   Acceptance: a second `vp run -r build` reports 0 "read and wrote" and ≥ 100/105 hits.
2. **D2 + X2 + X3:** move test outputs to `os.tmpdir()` (`packages/registry` `__test_out__`,
   bench-agent `.types`; WS1 handles the cli `__out__`), and move the react-next tsbuildinfo and the ghost-theme CSS
   out of the inputs. Acceptance: warm `-r check` 60/60 and `-r test` 59/59.
3. **D3:** enable vitest `fsModuleCache` (or the current equivalent; ask docspack) for
   components. Acceptance: 2731 tests pass three runs in a row, and record the time.
   Don't use `isolate:false` or happy-dom.
4. **D4 + D6 drift:** move the gate list into a single manifest (`scripts/gates.mjs`)
   consumed by `ready`, `ready:ci` and a parity test against `ci.yml`. A `scripts/ready.mjs`
   runner keeps regen → `check --fix` serial, runs the independent read-only pre-build gates
   concurrently (bounded by the CPU count), and keeps `shims:check` and both `dynamic:check`
   runs serial. Output buffered per gate, same exit codes. Acceptance: inject one failing gate
   and see `ready` fail, and record the wall time before and after.
5. **D6 caches:** cache `~/.cache/ms-playwright` (keyed by the Playwright version) and the
   cargo target used by the dynamic gates in `ci.yml`. Don't share build artifacts.

Acceptance: `pnpm ready` and `pnpm ready:ci` green, and the new gate-parity test.

## WS6: Rust crates DX and CI (model: sonnet)

Scope: root `Cargo.toml`, `crates/**`, `.github/workflows/rust.yml`, `rust-release.yml`,
`docs/USING-CASCIVO-*.md` (CLI usage sections only).

1. **D7:** switch to `Swatinem/rust-cache@v2` in `rust.yml` and `rust-release.yml`, drop the
   duplicate test steps (`:48`, `:50`), and move blitz and wasm into path-filtered jobs.
2. **D9 + X1:** set a per-crate `rust-version` that tells the truth (html 1.85 if it verifies;
   tui 1.88 is already declared; server and web 1.88; worker and blitz 1.91; check livo-cli),
   and add an MSRV `cargo check --locked` job.
3. **D8:** add `[profile.release]` (`lto="thin"` or `fat`, `codegen-units=1`, `strip=true`;
   measure). Keep the `fetch` default. Document the size in `USING-CASCIVO-HTML.md`.
4. **R6:** cascivo-html diagnostics: add a source line and caret to `diag.rs`, name tabs in the
   indentation error, collapse the table `row` cascade into one error, and point to
   `cascivo-html guide` when no suggestion exists. Snapshot tests.
5. **R10:** fix the `main.rs` usage drift (the missing-command text lists all subcommands, and
   `tokens --target`) and the guide's `check` line.
6. **R5 + R9:** add a workspace `[lints] missing_docs = "warn"` for public crates other than
   the generated `contract_gen.rs` (allow it there), a CI `RUSTDOCFLAGS=-D warnings cargo doc`
   for html, web and server, and a minimal `examples/` for server, web and worker.

Every crate `src/` change needs a `.changeset-rust/*.md` (`rust-changeset.yml`).

Acceptance: `cargo test -p cascivo-html -p cascivo-html-cli`, `cargo clippy --workspace`, the
MSRV job locally via `rustup run <ver>`, `pnpm html-kit:check`, `pnpm tui-kit:check`. No
crates.io publish.

## Order and conflicts

- All six can start at once. WS2 step 4 (i18n) may need component-side changes; if so they
  wait for WS3 to merge.
- WS3 and WS4 both affect `registry.json` through `pnpm regen`. Merge WS3 first, then
  regenerate in WS4.
- WS5 changes `ready` itself. The other workstreams run whatever `ready` exists on their base,
  and WS5 merges last or rebases.
