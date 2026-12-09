import { createRequire } from 'node:module'
import { defineConfig } from 'vite-plus'

// Bridge components onto Preact the way an adopter does: alias react / react-dom to
// preact/compat (signals-react resolves its own `react` import through the same alias, so
// no signals mapping is needed). Resolve to absolute file paths so vite can rewrite the
// imports inside externalized dist files. Scoped to the preact test project below, so the
// rest of the suite runs on real React.
//
// This exists because `preact/compat` has one behavioural difference cascivo depends on:
// a ref attached to a FUNCTION component resolves to the component instance, not the DOM
// node. `Dropdown` clones a consumer-supplied trigger and calls `.focus()` on that ref, so
// it threw `u.current?.focus is not a function` on every open/close under Preact while
// React with identical source threw nothing — a console error on an otherwise-working
// interaction, which is the first thing a developer evaluating cascivo with devtools open
// sees (2026-07-28 report C9). The reporter noted the sibling components sharing the
// pattern were never tested; this project covers them together.
const require = createRequire(import.meta.url)
const preactCompat = require.resolve('preact/compat')
const preactCompatClient = require.resolve('preact/compat/client')
const preactJsxRuntime = require.resolve('preact/jsx-runtime')
const preactSignals = require.resolve('@preact/signals')
const signalsRuntimeShim = require.resolve('./test/signals-runtime-shim.ts')
const preactAlias = [
  { find: /^react$/, replacement: preactCompat },
  { find: /^react-dom$/, replacement: preactCompat },
  { find: /^react-dom\/client$/, replacement: preactCompatClient },
  { find: /^react\/jsx-runtime$/, replacement: preactJsxRuntime },
  { find: /^react\/jsx-dev-runtime$/, replacement: preactJsxRuntime },
  // signal hooks → preact-native @preact/signals; the signals-react auto-track
  // runtime needs React internals absent on Preact, so useSignals() is no-op'd.
  { find: /^@preact\/signals-react\/runtime$/, replacement: signalsRuntimeShim },
  { find: /^@preact\/signals-react$/, replacement: preactSignals },
]

const PREACT_TEST = 'preact-compat.test.tsx'

export default defineConfig({
  test: {
    // Persist transformed modules between runs: roughly half of a cold run was jsdom/module
    // transform setup. Safe (unlike isolate:false or happy-dom) because every file still gets
    // its own fresh module graph; only the transform results are reused.
    fsModuleCache: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'react',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./src/setup.ts'],
          include: ['**/*.{test,spec}.?(c|m)[jt]s?(x)'],
          exclude: [
            '**/node_modules/**',
            `**/${PREACT_TEST}`,
            // Playwright, run by `test:browser` under node:test, not jsdom.
            '**/*.browser.test.ts',
            '**/html-conformance.test.tsx',
            '**/html-conformance.parity.test.tsx',
          ],
        },
      },
      {
        // Class names stay as authored so Rust's fixed `cv-<unit>-<local>` names can be
        // compared after stripping the prefix (crates/cascivo-html conformance).
        extends: true,
        test: {
          name: 'html-conformance',
          environment: 'node',
          css: { include: /.+/, modules: { classNameStrategy: 'non-scoped' } },
          include: ['test/html-conformance.test.tsx', 'test/html-conformance.parity.test.tsx'],
        },
      },
      {
        extends: true,
        resolve: { alias: preactAlias },
        test: {
          name: 'preact',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./src/setup.ts'],
          include: [`**/${PREACT_TEST}`],
        },
      },
    ],
  },
})
