/**
 * One import costs what one import should cost.
 *
 * `pnpm audit:bundle` measures each package's whole tree, so it cannot see the regression an
 * adopter actually feels: `import { Check } from '@cascivo/icons'` pulling all ~480 icons
 * (35.9 KB gz) because nothing told their bundler the icon factories are pure, or `Spinner`
 * carrying every component's i18n catalogue (7.3 KB gz) because the catalogue was one object.
 * Both passed every existing gate.
 *
 * So this bundles a one-line adopter entry per fixture against the real built `dist/` (the
 * published artifact, not source), the way an adopter's Vite/rolldown production build would:
 * minified, tree-shaken, with React and the signals runtime external because every app already
 * pays for those. It fails on a gzip budget per fixture. Like
 * `sparkline-subpath-size.test.ts`, a budget is raised deliberately with a note, never to make
 * a red run green.
 *
 * Only JavaScript is measured: component CSS is a separate asset an adopter can share across
 * imports, and `audit:bundle` already budgets it per package.
 *
 * Requires a prior `pnpm build`.
 */
import { gzipSync } from 'node:zlib'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strict as assert } from 'node:assert'
import { after, describe, it } from 'node:test'
import { build } from 'vite-plus'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = (pkg: string, file: string) => join(ROOT, 'packages', pkg, 'dist', file)

interface Fixture {
  name: string
  source: string
  /** Gzipped-byte ceiling for the minified JS of this one import. */
  budget: number
}

/*
 * Budgets, each set from a measured figure with headroom. Measured by this test on
 * 2026-12-08, before the bundle-efficiency sprint: Button 8171 B, Spinner 7924 B, LineChart
 * 21518 B (about 6.8 KB of each was the i18n catalogue), Check from the icons barrel 37220 B,
 * Check from its subpath 3134 B. After it (icons pure-annotated, i18n catalogue split per
 * namespace): Button 1497 B, Spinner 1272 B, LineChart 14862 B, Check 423 B / 445 B.
 */
const FIXTURES: Fixture[] = [
  {
    name: 'Button from @cascivo/react',
    source: "import { Button } from '@cascivo/react'\nexport { Button }\n",
    budget: 2 * 1024,
  },
  {
    name: 'Spinner from @cascivo/react',
    source: "import { Spinner } from '@cascivo/react'\nexport { Spinner }\n",
    budget: 2 * 1024,
  },
  {
    name: 'LineChart from @cascivo/charts',
    source: "import { LineChart } from '@cascivo/charts'\nexport { LineChart }\n",
    budget: 16 * 1024,
  },
  {
    name: 'Check from the @cascivo/icons barrel',
    source: "import { Check } from '@cascivo/icons'\nexport { Check }\n",
    budget: 1024,
  },
  {
    name: 'Check from the @cascivo/icons/icons/Check subpath',
    source: "import { Check } from '@cascivo/icons/icons/Check'\nexport { Check }\n",
    budget: 1024,
  },
]

/*
 * The fixture lives in a temp dir with no node_modules, so each package an adopter would
 * install is pointed at its built entry. Imports *inside* those dist files resolve normally,
 * through the workspace links, to the other packages' dist — the published graph.
 */
const ALIASES = [
  { find: /^@cascivo\/icons\/icons\/(.+)$/, replacement: dist('icons', 'icons/$1.js') },
  { find: /^@cascivo\/icons$/, replacement: dist('icons', 'index.js') },
  { find: /^@cascivo\/react$/, replacement: dist('react', 'index.js') },
  { find: /^@cascivo\/charts$/, replacement: dist('charts', 'index.js') },
]

/** What every React app already ships: not part of what one cascivo import costs. */
const EXTERNAL = [/^react($|\/)/, /^react-dom($|\/)/, /^@preact\/signals-(react|core)($|\/)/]

const work = mkdtempSync(join(tmpdir(), 'cascivo-single-import-'))
after(() => rmSync(work, { recursive: true, force: true }))

/** Bundle one fixture as an adopter's production build would; return its gzipped JS bytes. */
async function measure(fixture: Fixture, index: number): Promise<number> {
  const entry = join(work, `fixture-${index}.js`)
  writeFileSync(entry, fixture.source)
  const out = await build({
    configFile: false,
    root: work,
    logLevel: 'silent',
    resolve: { alias: ALIASES },
    build: {
      write: false,
      minify: true,
      lib: { entry, formats: ['es'], fileName: 'out' },
      rollupOptions: { external: EXTERNAL },
    },
  })
  const result = Array.isArray(out) ? out[0]! : out
  if (!('output' in result)) throw new Error(`${fixture.name}: the bundle produced no output`)
  let total = 0
  for (const file of result.output) {
    if (file.type === 'chunk') total += gzipSync(file.code).length
  }
  return total
}

describe('single-import size', () => {
  it('is built (run `pnpm build` first)', () => {
    for (const file of [dist('react', 'index.js'), dist('icons', 'index.js')]) {
      assert.ok(existsSync(file), `${file} does not exist. This check measures the real artifact.`)
    }
  })

  for (const [index, fixture] of FIXTURES.entries()) {
    it(`${fixture.name} fits ${fixture.budget} B gzip`, async () => {
      const size = await measure(fixture, index)
      console.log(`  ${fixture.name}: ${size} B gzip (budget ${fixture.budget} B)`)
      assert.ok(
        size <= fixture.budget,
        `${fixture.name} costs ${size} B gzipped, over its ${fixture.budget} B budget. ` +
          'Something reachable from this one import stopped tree-shaking — an unannotated ' +
          'module-scope call, a shared chunk, or a catalogue object — or the budget needs a ' +
          'deliberate, documented raise.',
      )
    })
  }
})
