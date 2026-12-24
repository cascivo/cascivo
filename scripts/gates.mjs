/**
 * The gate manifest: the single list behind `pnpm ready`, `pnpm ready:ci`, `pnpm ready:serial`
 * and the CI parity test (`scripts/checks/gates-parity.test.ts`).
 *
 * ## Why
 *
 * `ready`, `ready:ci` and `.github/workflows/ci.yml` were three hand-kept lists that drifted:
 * `ready:ci` lacked 15 gates that `ready` ran, and CI ran gates neither script knew about
 * (sprint 2026-12 findings D4 and D6). `ready` also ran ~55 gates one after another although
 * most of the pre-build ones only read source.
 *
 * ## Adding a gate (the one place)
 *
 * 1. Add a root `package.json` script for it (or use a plain command as `cmd`).
 * 2. Add one entry below, in the position it must run in. Set `ready` (runs in `pnpm ready` and
 *    `pnpm ready:ci`), `inCi` and, when it is in CI, `ciJob`.
 * 3. If `inCi` is true, add the matching `run:` step to `ci.yml` in that job. The parity test
 *    fails until the two agree, in both directions.
 * 4. `serial: false` is a claim that the gate only reads the repository (it may write under
 *    `os.tmpdir()`) and shares no port, browser profile or output directory with its
 *    neighbours. Anything that writes into the repo, builds, launches a browser or a server,
 *    or is slow enough to starve the others, stays `serial: true`.
 *
 * ## Scheduling
 *
 * Gates run in manifest order. A `serial` gate is a barrier: everything before it finishes
 * first and nothing after it starts until it finishes. A run of consecutive non-serial gates
 * forms one wave that runs concurrently (bounded by `--concurrency`). `ready:serial` runs the
 * same list one gate at a time.
 *
 * @typedef {'pre' | 'build' | 'post' | 'verify'} Phase
 * @typedef {object} Gate
 * @property {string} id Unique id; the pnpm script name when `cmd` is `pnpm <id>`.
 * @property {string} cmd Shell command run from the repo root.
 * @property {string} [cmdCi] Replaces `cmd` under `ready:ci`.
 * @property {string[]} [ciCmds] How `ci.yml` spells the command, when it differs from `cmd`.
 * @property {Phase} phase
 * @property {boolean} serial Must not overlap any other gate.
 * @property {boolean} readOnly Writes nothing into the repository.
 * @property {boolean} ready Runs in `pnpm ready` (and `pnpm ready:ci`).
 * @property {boolean} [readyCi] Overrides `ready` for `pnpm ready:ci`.
 * @property {boolean} inCi Runs in `.github/workflows/ci.yml`.
 * @property {string | string[]} [ciJob] The ci.yml job(s) that run it.
 * @property {string} [note] Why it is placed, flagged or excluded the way it is.
 */

/**
 * Flags for a gate that only reads source and can share a wave.
 * @param {Phase} phase
 */
const readOnly = (phase) => ({ phase, serial: false, readOnly: true })

/** @type {Gate[]} */
export const GATES = [
  // ── pre-build, serial: these write files every later gate reads ──────────────────────────
  {
    id: 'clean',
    cmd: 'pnpm clean',
    phase: 'pre',
    serial: true,
    readOnly: false,
    ready: false,
    readyCi: true,
    inCi: false,
    note: 'ready:ci only: deletes every dist and the vp cache to mirror a fresh CI checkout.',
  },
  {
    id: 'regen',
    cmd: 'pnpm regen',
    phase: 'pre',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: 'drift',
    note: 'Rewrites generated artifacts; every later gate reads them.',
  },
  {
    id: 'vp-check-fix',
    cmd: 'vp check --fix',
    ciCmds: ['vp check', 'vp check --fix'],
    phase: 'pre',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: ['lint', 'drift'],
    note: 'Formats and autofixes in place; must follow regen and precede every reader.',
  },

  // ── pre-build, concurrent: source readers (writes only under os.tmpdir()) ────────────────
  {
    id: 'breakpoint:check',
    cmd: 'pnpm breakpoint:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  { id: 'screens:check', cmd: 'pnpm screens:check', ...readOnly('pre'), ready: true, inCi: false },
  { id: 'tone:check', cmd: 'pnpm tone:check', ...readOnly('pre'), ready: true, inCi: false },
  {
    id: 'container-preference:check',
    cmd: 'pnpm container-preference:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'orphan-checks:check',
    cmd: 'pnpm orphan-checks:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'lint:host-strict',
    cmd: 'pnpm lint:host-strict',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'lint',
  },
  {
    id: 'lint:host-eslint',
    cmd: 'pnpm lint:host-eslint',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'lint',
  },
  {
    id: 'lint:host-eslint:test',
    cmd: 'pnpm lint:host-eslint:test',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'lint',
  },
  {
    id: 'brand:check',
    cmd: 'pnpm brand:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'claims:check',
    cmd: 'pnpm claims:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'skills:check',
    cmd: 'pnpm skills:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'recurrence:check',
    cmd: 'pnpm recurrence:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'release:check',
    cmd: 'pnpm release:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
    note: 'changeset-format runs `vp fmt` on a mkdtemp copy, never on the repo.',
  },
  {
    id: 'regen:check',
    cmd: 'pnpm regen:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'drift',
    note: 'Writes its fixtures under os.tmpdir() only.',
  },
  {
    id: 'html-kit:check',
    cmd: 'pnpm html-kit:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
    note: 'Imports the generators; their writes are behind import.meta.main.',
  },
  {
    id: 'contract:check',
    cmd: 'pnpm contract:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'drift',
  },
  { id: 'tui-kit:check', cmd: 'pnpm tui-kit:check', ...readOnly('pre'), ready: true, inCi: false },
  {
    id: 'schema:check',
    cmd: 'pnpm schema:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'drift',
  },
  {
    id: 'meta:check',
    cmd: 'pnpm meta:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'i18n:check',
    cmd: 'pnpm i18n:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'docs-routes:check',
    cmd: 'pnpm docs-routes:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'llms:check',
    cmd: 'pnpm llms:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'layers:check',
    cmd: 'pnpm layers:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'unlayered:check',
    cmd: 'pnpm unlayered:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'reduced-motion:check',
    cmd: 'pnpm reduced-motion:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'reset:check',
    cmd: 'pnpm reset:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'popover:check',
    cmd: 'pnpm popover:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'dead-props:check',
    cmd: 'pnpm dead-props:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'doc-urls:check',
    cmd: 'pnpm doc-urls:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'primitives:check',
    cmd: 'pnpm primitives:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'apg:check',
    cmd: 'pnpm apg:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'accent-text:check',
    cmd: 'pnpm accent-text:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'muted-text:check',
    cmd: 'pnpm muted-text:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'email:tokens:check',
    cmd: 'pnpm email:tokens:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'email:caniemail:check',
    cmd: 'pnpm email:caniemail:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'email:primitives:check',
    cmd: 'pnpm email:primitives:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'email:visual:baselines:check',
    cmd: 'pnpm email:visual:baselines:check',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
  },
  {
    id: 'visual:baselines:check',
    cmd: 'pnpm visual:baselines:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  // Cheap (<1s) source guards CI ran but neither ready script did (D6).
  {
    id: 'audit:signals',
    cmd: 'pnpm audit:signals',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'demos:storage:check',
    cmd: 'pnpm demos:storage:check',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'deps:check:test',
    cmd: 'pnpm deps:check:test',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'deps:check',
    cmd: 'pnpm deps:check',
    ...readOnly('pre'),
    ready: false,
    inCi: true,
    ciJob: 'guards',
    note: 'Not a separate ready gate: `pnpm regen` already runs it.',
  },
  {
    id: 'deps:smoke',
    cmd: 'pnpm deps:smoke',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'docs:coverage',
    cmd: 'pnpm docs:coverage',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'audit:stories',
    cmd: 'pnpm audit:stories',
    ...readOnly('pre'),
    ready: true,
    inCi: true,
    ciJob: 'guards',
  },
  {
    id: 'audit:animation',
    cmd: 'pnpm audit:animation',
    ...readOnly('pre'),
    ready: false,
    inCi: true,
    ciJob: 'guards',
    note: 'Not a separate ready gate: `pnpm motion:check` runs it first.',
  },
  {
    id: 'gates:parity',
    cmd: 'node --experimental-strip-types --test scripts/checks/gates-parity.test.ts',
    ...readOnly('pre'),
    ready: true,
    inCi: false,
    note: 'This manifest against package.json and ci.yml.',
  },

  // ── build: a barrier ─────────────────────────────────────────────────────────────────────
  {
    id: 'build',
    cmd: 'vp run -r build',
    cmdCi: 'vp run -r --concurrency-limit 1 build',
    ciCmds: ['vp run -r --no-cache build'],
    phase: 'build',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: ['build-guards', 'typecheck', 'test'],
    note: 'ready:ci builds cold (after clean) and one package at a time, as CI does.',
  },

  // ── post-build ───────────────────────────────────────────────────────────────────────────
  {
    id: 'scaffold:check',
    cmd: 'pnpm scaffold:check',
    phase: 'post',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: false,
    note: 'scaffold-lint and scaffold-blueprint-lint mkdtemp inside scripts/checks/host-lint/eslint and run the built CLI.',
  },
  // Concurrent: each reads dist (and source) and writes nothing.
  {
    id: 'audit:bundle',
    cmd: 'pnpm audit:bundle',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'ssr:check',
    cmd: 'pnpm ssr:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'css-contract:check',
    cmd: 'pnpm css-contract:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'motion:check',
    cmd: 'pnpm motion:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'site-layer-order:check',
    cmd: 'pnpm site-layer-order:check',
    ...readOnly('post'),
    ready: true,
    inCi: false,
  },
  {
    id: 'sparkline:size:check',
    cmd: 'pnpm sparkline:size:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'single-import:size:check',
    cmd: 'pnpm single-import:size:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Bundles one-line adopter entries against the built dist; rolldown writes only under os.tmpdir().',
  },
  {
    id: 'solid-htmx:size:check',
    cmd: 'pnpm solid-htmx:size:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Gzips the built solid-htmx island.css: the per-unit CSS recipe stays under 25 KB.',
  },
  {
    id: 'site:size:check',
    cmd: 'pnpm site:size:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Reads apps/site/dist: the docs route weight and that registry.json is emitted once.',
  },
  {
    id: 'site:sitemap:check',
    cmd: 'pnpm site:sitemap:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Reads apps/site/dist: every sitemap <loc> has a prerendered file.',
  },
  {
    id: 'links:check',
    cmd: 'pnpm links:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Resolves every href against the route table and apps/site/dist, so it runs after the build.',
  },
  {
    id: 'rsc:check',
    cmd: 'pnpm rsc:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'dts-tsdoc:check',
    cmd: 'pnpm dts-tsdoc:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'api:check',
    cmd: 'pnpm api:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'type-exports:check',
    cmd: 'pnpm type-exports:check',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Ran after shims/docspack in the old chain; it reads neither, so it joins this wave.',
  },
  {
    id: 'doctor',
    cmd: 'node packages/cli/dist/index.mjs doctor --ci',
    ...readOnly('post'),
    ready: true,
    inCi: true,
    ciJob: 'test',
    note: 'Sub-second; was CI-only.',
  },
  {
    id: 'shims:check',
    cmd: 'pnpm shims:check',
    phase: 'post',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Regenerates and formats apps/site/src/shims in place, then diffs.',
  },
  {
    id: 'docspack:check',
    cmd: 'pnpm docspack:check',
    phase: 'post',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'build-payload rewrites packages/docspack/llms and llms.txt before the doctor reads them.',
  },
  {
    id: 'isolated:check',
    cmd: 'pnpm isolated:check',
    phase: 'post',
    serial: true,
    readOnly: false,
    ready: false,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Packs and installs tarballs; slow. Run it by hand after changing a published package.',
  },
  // Browser gates: each launches Chromium; kept serial for memory and determinism.
  {
    id: 'computed:check',
    cmd: 'pnpm computed:check',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'design:check',
    cmd: 'pnpm design:check',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'rtl:check',
    cmd: 'pnpm rtl:check',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'elements:check',
    cmd: 'pnpm elements:check',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'keyboard:check',
    cmd: 'pnpm keyboard:check',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Component keyboard/a11y regressions in real Chromium (menu, alert-dialog, date pickers); bundles src in memory.',
  },
  {
    id: 'dynamic:check',
    cmd: 'pnpm dynamic:check',
    phase: 'post',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'cargo build into target/, a local server and a browser.',
  },
  {
    id: 'dynamic:check:starter',
    cmd: 'pnpm dynamic:check:starter',
    phase: 'post',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Same harness as dynamic:check; both cargo-build into the shared target/ (and its lock).',
  },
  // CI-only post-build canaries: slow, browser- or install-heavy.
  {
    id: 'bare-page:check',
    cmd: 'pnpm bare-page:check',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: false,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'no-js:check',
    cmd: 'pnpm no-js:check',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: false,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'astro-islands:build',
    cmd: 'pnpm exec vp run --filter @cascivo/example-astro-islands build',
    phase: 'post',
    serial: true,
    readOnly: false,
    ready: false,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Already built by the -r build; CI repeats it as a named regression step.',
  },
  {
    id: 'framework:check',
    cmd: 'pnpm framework:check',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: false,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Scaffolds and installs real framework apps from tarballs; up to 15 minutes.',
  },
  {
    id: 'onboarding:smoke',
    cmd: 'pnpm onboarding:smoke',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: false,
    inCi: true,
    ciJob: 'build-guards',
    note: 'create → npm install → add → doctor --ci in a temp dir against the local registry; installs from npm, so CI only.',
  },
  {
    id: 'ghost-theme:check',
    cmd: 'pnpm exec vp run --filter @cascivo/example-ghost-theme check',
    phase: 'post',
    serial: true,
    readOnly: false,
    ready: false,
    inCi: true,
    ciJob: 'build-guards',
  },
  {
    id: 'audit:landing',
    cmd: 'pnpm audit:landing',
    phase: 'post',
    serial: true,
    readOnly: true,
    ready: false,
    inCi: true,
    ciJob: 'build-guards',
    note: 'Real-browser performance budget; timing-sensitive, so never beside other work.',
  },

  // ── verify: whole-repo, CPU-heavy, serial ────────────────────────────────────────────────
  {
    id: 'check',
    cmd: 'vp run -r check',
    ciCmds: ['vp run -r --no-cache check'],
    phase: 'verify',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: 'typecheck',
  },
  {
    id: 'test',
    cmd: 'vp run -r test',
    ciCmds: ['vp run -r --no-cache test'],
    phase: 'verify',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: 'test',
  },
  {
    id: 'compiler:check',
    cmd: 'pnpm compiler:check',
    phase: 'verify',
    serial: true,
    readOnly: false,
    ready: true,
    inCi: true,
    ciJob: 'test',
  },
]

/**
 * The gates a mode runs, in order, with the mode's command resolved.
 * @param {readonly Gate[]} gates
 * @param {{ ci?: boolean }} [opts]
 * @returns {Gate[]}
 */
export function selectGates(gates, opts = {}) {
  const ci = opts.ci === true
  return gates
    .filter((g) => (ci ? (g.readyCi ?? g.ready) : g.ready))
    .map((g) => (ci && g.cmdCi !== undefined ? { ...g, cmd: g.cmdCi } : g))
}

/**
 * @typedef {{ concurrent: boolean, gates: Gate[] }} Wave
 */

/**
 * Splits gates into waves: each serial gate alone, each run of consecutive non-serial gates
 * together. With `serial`, every gate is its own wave.
 * @param {readonly Gate[]} gates
 * @param {{ serial?: boolean }} [opts]
 * @returns {Wave[]}
 */
export function planWaves(gates, opts = {}) {
  /** @type {Wave[]} */
  const waves = []
  for (const g of gates) {
    const last = waves.at(-1)
    if (g.serial || opts.serial === true) waves.push({ concurrent: false, gates: [g] })
    else if (last?.concurrent) last.gates.push(g)
    else waves.push({ concurrent: true, gates: [g] })
  }
  return waves
}
