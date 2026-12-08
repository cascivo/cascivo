# Sprint 2026-12: findings

Study session, 2026-12-08. Round 1: six parallel surveys. Round 2: adversarial verification of
about 40 claims. Every number below was measured on a 4-core container against a fresh build
(cold `pnpm build` 86s, warm 34s). Verdicts: **R** = reproduced, **P** = partly true (the
correction is noted), **✗** = dropped.

## CLI, MCP and AI docs

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| A1 | `cascivo add <name> --dry-run` writes files and `cascivo.lock`, and exits 1 | `packages/cli/src/commands/add.ts` bare-name loop (~330-421); `dryRun` is checked only on the registry and npm paths | R |
| A2 | MCP `list_components {}` returns 1,266,029 bytes (~316k tokens), more than an agent can read | `packages/mcp/src/registry.ts:102`, `server.ts:145` | R |
| A3 | `select_component` ranks wrongly: "pick a date range" → LineChart, "toggle switch" → HeaderPanel | `packages/mcp/src/select.ts:26-43`: substring match, no stopwords, ignores name/aliases | R |
| A4 | `search_components` returns full manifests with no ranking ("date" → 36,858 bytes) | `registry.ts:259-273` | R |
| A5 | Large default responses: `get_variant_matrix {}` 149KB, `get_tokens {}` 92KB | `server.ts` ~815, ~881 | R (default is not changed: breaking) |
| A6 | `cascivo add buton` exits 0 and prints the styling hint; MCP not-found has no suggestions | `add.ts:277`, `server.ts:180` | R |
| A7 | `list`/`search`/`view` take ~510-980ms: the 1.66MB registry is fetched network-first on every call; there is no `--json` | `packages/cli/src/utils/registry.ts:189`, `utils/http.ts:162` | P |
| A8 | llms.txt says "22 page blocks" and "12 page blocks"; these are two different sets with clashing labels | `scripts/llms/generate.ts:628,683,1458` | R |
| A9 | Stale "cascade" names: MCP tool text, `CASCADE_REGISTRIES`, and `registry build` defaults to `cascade-registry.json` while `template-init` writes `cascivo-registry.json` | `cli/src/index.ts:299`, `commands/registry.ts:41`, `template-init.ts:95` | R |
| A10 | The `list_components` category enum lacks `layout` (27 entries rejected) | `server.ts:136` | R |

## Bundle and runtime

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| B1 | One icon from the `@cascivo/icons` barrel costs 110KB raw / 35.9KB gz; the subpath costs 2.7KB gz. With `@__PURE__` on `createIcon(...)` it would cost 748B | the generator never annotates (`scripts/icons/generate.mjs`, `packages/icons/src/generated.tsx`); "tree-shakeable" claims in the package description, `vite.icons.config.ts` and `bundle-check.ts` are false | P (the cause is the generator, not `minify.ts`) |
| B2 | i18n sets a 6.8KB gz floor: Spinner alone costs 7.3KB gz, Button 7.5KB | `packages/i18n/src/builtin.ts:8` is one object, and `de` is registered at module scope | R (opt-in `de` would be breaking, so dropped) |
| B3 | LineChart costs 19KB gz (about 6.8KB of it i18n); ChartFrame pulls in toolbox, export and zoom | `packages/charts/src/chart-frame/*` | P |
| B4 | `audit:bundle` measures only whole trees, so single-import regressions go unseen | precedent `scripts/checks/sparkline-subpath-size.test.ts` | R |
| B5 | Calendar builds 3 `Intl.DateTimeFormat` per render; also date-range-picker and number-input | `calendar.tsx:160-172`; cached factories already exist in `packages/i18n/src/format.ts` | R |
| B6 | `useMachine` returns a new `send` on every render | `packages/core/src/machine.ts:13` | R |

## Component API

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| B7 | The render-phase mirror guard is bypassed; three components write controlled props into signals during render | `scripts/checks/render-phase-mirror.test.ts:64` regex; `password-input.tsx:74`, `editable.tsx:93`, `otp-input.tsx:44` | R |
| B8 | `RadioGroup.onChange(value)` | `docs/AI-RULES.md:144` bans value-carrying `onChange` aliases with no exceptions | ✗ (conflicts with policy; logged for the 2.0 list) |
| B9 | Modal, Sheet and HeaderPanel use `onClose`, and AlertDialog has only confirm/cancel, while 12 components use `onOpenChange` | | R (the fix adds `onOpenChange`) |
| B10 | 8 controlled components have no `defaultValue`: editable, otp-input, rating-group, reorder-list, segmented-control, tags-input, wheel-picker, swap | | R |
| B11 | Alert and Toast use `destructive`, progress* use `error`; none of them is covered by the Tone guard | `scripts/checks/vocabulary.test.ts` `TONE_COMPONENTS` | R |

## Docs site (`apps/site`)

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| C1 | In-app links to `/llms.txt`, `/registry.json` and `*.md` render "Page not found"; modifier-clicks are also intercepted | `src/router.ts:57-63` | R |
| C2 | 24 `/docs/*` routes in the sitemap have no prerendered file, so they are served as HTTP 404 | `vite.config.ts:178` `DOCS_STATIC_PRERENDER`; no SPA fallback | R |
| C3 | Search indexes components plus 15 pages (no guides, FAQ or CLI); "button" ranks MenuButton first | `src/marketing/search/buildIndex.ts`; the dialog bypasses `SearchIndex.search()` | R |
| C4 | Every docs route costs ~787KB gz in 80 requests; the whole registry (264KB gz) is bundled, and 30+ pages are imported statically | `src/data.ts:1`, `src/DocsApp.tsx:25-63` | R |
| C5 | The search chunk on the marketing site is 270KB gz, and the registry ships twice (1.1MB each); a slim index would be 14KB gz | `buildIndex.ts:1` | P (marketing entry only) |
| C6 | 59 of 218 component pages have no live preview (16 of them plain components) | `ComponentPage.tsx:169` | R |
| C7 | Component pages don't show contractTier, anatomy or clientJs, and don't link to `/llms/<name>.md`; the Rust guides are missing from the sidebar | `ComponentPage.tsx`, `DocsApp.tsx:104-143` | R |
| C8 | Broken internal links (WhyCascadePage ×7, `guides/data.ts:283`, `AiPage.tsx:185,197`); `links:check` accepts any `/docs/` prefix | `scripts/quality/landing-links.ts:23` | R |

## Build, test and CI

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| D1 | A warm build still misses 11 tasks: they read and write the same paths (docs, cli shebang, mcp postbuild, ghost-theme, react-next, storybook), and astro misses on `OLDPWD` | per-package `run.tasks.*.cache` | R |
| D2 | `check`/`test` warm hit rates are 56/60 and 51/59; the five tasks that modify their own inputs are real | registry, cli, bench-agent tests write into the source tree | P (0% was measured cold) |
| D3 | `@cascivo/components#test` takes 86-95s, 55% of it jsdom setup. `fsModuleCache` is safe; `isolate:false` and happy-dom are unsafe because module-level state exists | `packages/components/vite.config.ts` | R |
| D4 | `ready` runs about 55 gates serially; the pre-build gates take 71s, of which three take 48s. regen, `vp check --fix`, `shims:check` and `dynamic:*` must stay serial | `package.json:136` | R |
| D5 | `props-parity` and `typedefs-parity` take 10s each, each with its own ts-morph Project | wall-clock gain is under 10s | ✗ (low value) |
| D6 | CI has no Playwright or cargo cache. `ready`, `ready:ci` and `ci.yml` keep drifting gate lists (`ready:ci` lacks 15 gates). The triple build is deliberate (`ci.yml:33-41`) | | P |

## Rust

| # | Finding | Evidence | Verdict |
| --- | --- | --- | --- |
| D7 | `rust.yml` caches a 14GB `target` under an exact `Cargo.lock` key with no restore-keys; two test steps duplicate each other (`:48`, `:50`); Blitz compiles for every change | `rust.yml:38-55` | R |
| D8 | No `[profile.release]`: LTO, codegen-units 1 and strip give 3.25MB instead of 4.78MB (-32%). Flipping the `fetch` default is breaking (`USING-CASCIVO-HTML.md:29`) | | P (profile only) |
| D9 | The declared MSRV 1.85 is false: the locked dependencies need 1.88 (server, web) and 1.91 (worker), and no CI job checks it | `Cargo.toml:7` | R |
| R6 | Parse errors have no source snippet or caret; tab indents are not named; one bad table `row` produces a 22-item cascade | `crates/cascivo-html/src/diag.rs:24`, `parse.rs:380` | R1 only |
| R5 | `missing_docs` is enforced only in cascivo-tui; CI never runs `cargo doc` | | R1 only |
| R9 | `cascivo-server`, `cascivo-web` and `cascivo-worker` have no `examples/` | | R1 only |

## Dropped or deferred

B8 (policy conflict), D5 (low value), sharing build artifacts in CI (deliberate),
`isolate:false`/happy-dom (flaky), flipping the `fetch` default (breaking), changing
`get_component compact` (breaking), filling the coverage gaps (Table, range slider, tour) as
new-component work for the factory backlog, and the one-off synonym aliases (hint/helperText…,
low value).
