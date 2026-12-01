/**
 * Builds the installable package into `dist/pack/` (the tarball root): bundled JS per subpath,
 * `.d.ts` with TSDoc, `ui.css` and a manifest with no `workspace:` specifiers. The in-repo
 * `package.json` keeps pointing at `src/` for development; only this output is packed.
 *
 * `@cascivo/css` is not on npm, so it is bundled into `vite.js` (the class map the inliner needs)
 * and `ui.css` is built from the contract; neither is a dependency of the tarball.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite-plus'
import solid from 'vite-plugin-solid'
import { buildUiCss } from './build-ui-css.ts'
import { CONTRACT_JSON, REPO_ROOT, type Contract } from '../../../scripts/contract/generate.ts'

const PKG = fileURLToPath(new URL('..', import.meta.url))
export const STAGE = join(PKG, 'dist/pack')
const TYPES = join(PKG, 'dist/.types')

/** Exact pins of what the packed package installs. Checked against the installed copy below. */
export const PACKED_VERSION = '0.1.0'
const PINNED_DEPS = { 'vite-plugin-solid': '2.11.17' } as const

const ENTRIES = {
  index: 'src/index.ts',
  vite: 'src/vite.ts',
  testing: 'src/testing.ts',
  form: 'src/form.ts',
  ui: 'src/ui/index.ts',
} as const

function readJson(path: string): Record<string, unknown> {
  const v: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new Error(`${path}: not an object`)
  return Object.fromEntries(Object.entries(v))
}

function manifest(): Record<string, unknown> {
  const src = readJson(join(PKG, 'package.json'))
  const deps = src['dependencies']
  const solidVersion =
    typeof deps === 'object' && deps !== null
      ? Object.entries(deps).find(([k]) => k === 'solid-js')?.[1]
      : undefined
  if (typeof solidVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(solidVersion))
    throw new Error('package.json: solid-js must be an exact version')
  for (const [name, pin] of Object.entries(PINNED_DEPS)) {
    const installed = readJson(join(PKG, 'node_modules', name, 'package.json'))['version']
    if (installed !== pin)
      throw new Error(
        `${name}: pinned ${pin} in build-dist.ts but ${String(installed)} is installed`,
      )
  }
  const sub = (types: string, js: string) => ({ types, default: js })
  return {
    name: src['name'],
    version: PACKED_VERSION,
    description: src['description'],
    type: 'module',
    license: 'MIT',
    sideEffects: ['*.css'],
    exports: {
      './package.json': './package.json',
      '.': sub('./index.d.ts', './index.js'),
      './jsx-runtime': { types: './jsx.d.ts' },
      './jsx-dev-runtime': { types: './jsx.d.ts' },
      './vite': sub('./vite.d.ts', './vite.js'),
      './testing': sub('./testing.d.ts', './testing.js'),
      './form': sub('./form.d.ts', './form.js'),
      './ui': sub('./ui/index.d.ts', './ui.js'),
      './ui.css': './ui.css',
    },
    dependencies: { 'solid-js': solidVersion, ...PINNED_DEPS },
    // vite-plugin-solid accepts vite 3-9; the livo preset only needs the `Plugin` type.
    peerDependencies: { vite: '>=6.0.0' },
  }
}

/**
 * `rewriteRelativeImportExtensions` leaves `.ts` specifiers in declarations; a consumer without
 * `allowImportingTsExtensions` would reject them. `./x.js` resolves to `x.d.ts`.
 */
function rewriteSpecifiers(dir: string): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) rewriteSpecifiers(p)
    else if (e.name.endsWith('.d.ts')) {
      const text = readFileSync(p, 'utf8')
      const out = text.replace(/(['"]\.{1,2}\/[^'"]*?)(?:\.d)?\.tsx?(['"])/g, '$1.js$2')
      if (out !== text) writeFileSync(p, out)
    }
  }
}

export async function buildDist(): Promise<string> {
  rmSync(STAGE, { recursive: true, force: true })
  rmSync(TYPES, { recursive: true, force: true })
  mkdirSync(STAGE, { recursive: true })

  await build({
    root: PKG,
    configFile: false,
    logLevel: 'warn',
    mode: 'production',
    plugins: [solid({ ssr: false })],
    resolve: { alias: { '@cascivo/css': join(PKG, '../css/src/index.ts') } },
    build: {
      outDir: STAGE,
      emptyOutDir: false,
      minify: false,
      target: 'es2022',
      lib: {
        entry: Object.fromEntries(Object.entries(ENTRIES).map(([k, v]) => [k, join(PKG, v)])),
        formats: ['es'],
        fileName: (_format: string, name: string) => `${name}.js`,
      },
      rollupOptions: {
        external: [/^solid-js(\/|$)/, 'vite', 'vite-plugin-solid', /^node:/],
        output: { chunkFileNames: 'chunks/[name]-[hash].js' },
      },
    },
  })

  const tsc = spawnSync(
    process.execPath,
    [join(PKG, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.build.json'],
    { cwd: PKG, encoding: 'utf8' },
  )
  if (tsc.status !== 0) throw new Error(`tsc declaration emit failed:\n${tsc.stdout}${tsc.stderr}`)
  // `.d.ts` sources are not emitted by tsc.
  cpSync(join(TYPES, 'src'), STAGE, { recursive: true })
  cpSync(join(PKG, 'src/jsx.d.ts'), join(STAGE, 'jsx.d.ts'))
  rewriteSpecifiers(STAGE)
  rmSync(TYPES, { recursive: true, force: true })

  const contract = JSON.parse(readFileSync(join(REPO_ROOT, CONTRACT_JSON), 'utf8')) as Contract
  writeFileSync(join(STAGE, 'ui.css'), buildUiCss(contract))
  writeFileSync(join(STAGE, 'package.json'), `${JSON.stringify(manifest(), null, 2)}\n`)
  return STAGE
}

if (import.meta.main) {
  const out = await buildDist()
  const n = (d: string): number =>
    readdirSync(d, { withFileTypes: true }).reduce(
      (c, e) => c + (e.isDirectory() ? n(join(d, e.name)) : 1),
      0,
    )
  process.stdout.write(`built ${n(out)} files into ${out}\n`)
}
