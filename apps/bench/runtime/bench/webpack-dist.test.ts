/**
 * O2 (sprint 2026-12 round 2): the dev warnings used to read `globalThis.process?.env`, which
 * only Vite/Rolldown fold. webpack 5 kept them, so adopters on webpack shipped every warning
 * string to production. `isDev()`/`devWarn()` in `@cascivo/core` now read
 * `process.env.NODE_ENV` literally; this bundles the published dist of `@cascivo/react` (and
 * through it `@cascivo/core` and `@cascivo/i18n`) with webpack 5 the way an adopter would and
 * checks the strings are gone in production and present in development.
 *
 * Needs the packages built (`pnpm ready` builds before it tests).
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import webpack from 'webpack'

const HERE = import.meta.dirname
const PKG_ROOT = resolve(HERE, '..')
const REACT_DIST = resolve(PKG_ROOT, '../../../packages/react/dist/index.js')

// One phrase from each dev warning the fix covers.
const WARNINGS = [
  'has no accessible name', // DataTable unnamed
  'overflows its container', // DataTable overflow
  'rows with neither ', // DataTable large plain table
  'both the Field and its child control define', // Field double label
  'is mounted, so the', // core setTheme without ThemeProvider
  'no message is defined for the key', // i18n translateKey
]

type Mode = 'production' | 'development'

function bundle(mode: Mode, outDir: string): Promise<string> {
  const entry = join(outDir, 'entry.js')
  // A namespace import kept alive keeps every export, so nothing is tree-shaken away by
  // being unused: only the NODE_ENV guard can remove the strings.
  writeFileSync(entry, "import * as all from '@cascivo/react'\nglobalThis.__all = all\n")
  return new Promise((done, fail) => {
    webpack(
      {
        mode,
        devtool: false,
        context: outDir,
        entry,
        output: { path: outDir, filename: `${mode}.js` },
        resolve: { modules: [join(PKG_ROOT, 'node_modules'), 'node_modules'] },
        externals: {
          react: 'React',
          'react-dom': 'ReactDOM',
          'react-dom/client': 'ReactDOM',
          'react/jsx-runtime': 'ReactJSX',
          '@preact/signals-react': 'Signals',
          '@preact/signals-react/runtime': 'SignalsRuntime',
        },
        plugins: [new webpack.IgnorePlugin({ resourceRegExp: /\.css$/ })],
        performance: { hints: false },
      },
      (err, stats) => {
        if (err) return fail(err)
        if (stats?.hasErrors()) return fail(new Error(stats.toString('errors-only')))
        done(readFileSync(join(outDir, `${mode}.js`), 'utf8'))
      },
    )
  })
}

describe('webpack 5 strips cascivo dev warnings from production bundles', () => {
  let outDir = ''
  const code: Partial<Record<Mode, string>> = {}

  beforeAll(async () => {
    if (!existsSync(REACT_DIST)) {
      throw new Error(`${REACT_DIST} is missing: build the workspace first (pnpm ready).`)
    }
    outDir = mkdtempSync(join(tmpdir(), 'cascivo-webpack-dist-'))
    code.production = await bundle('production', outDir)
    code.development = await bundle('development', outDir)
  }, 240_000)

  afterAll(() => {
    if (outDir !== '') rmSync(outDir, { recursive: true, force: true })
  })

  it.each(WARNINGS)('keeps "%s" in development (the probe is live)', (phrase) => {
    expect(code.development).toContain(phrase)
  })

  it.each(WARNINGS)('drops "%s" in production', (phrase) => {
    expect(code.production).not.toContain(phrase)
  })
})
