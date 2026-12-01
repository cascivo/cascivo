import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { build, type Plugin } from 'vite-plus'
import solid from 'vite-plugin-solid'

/** Kill criterion 8 (PLAN §3): the facade plus Solid's web module, minified, gzip -9. */
export const BUDGET_BYTES = 15 * 1024

const ENTRY = 'virtual:livo-budget'
const src = join(import.meta.dirname, '../src/index.ts')

// `export *` keeps every export alive: the upper bound, not a tree-shaken app (PLAN D7 a).
// `render` collides between the facade and solid-js/web and is deduped by the bundler, so the
// size is facade + web: an upper bound.
const entry: Plugin = {
  name: 'livo-budget-entry',
  enforce: 'pre',
  resolveId: (id) => (id === ENTRY ? `\0${ENTRY}` : null),
  load: (id) =>
    id === `\0${ENTRY}`
      ? `export * from ${JSON.stringify(src)}\nexport * from 'solid-js/web'\n`
      : null,
}

export async function measureBudget(): Promise<number> {
  const res = await build({
    root: join(import.meta.dirname, '..'),
    configFile: false,
    logLevel: 'silent',
    mode: 'production',
    plugins: [entry, solid({ ssr: false })],
    resolve: { conditions: ['browser', 'production'] },
    build: {
      write: false,
      minify: true,
      target: 'es2022',
      // Not `lib`: it resolves its entry as a file. Strict signatures keep every export alive.
      rollupOptions: { input: ENTRY, preserveEntrySignatures: 'strict' },
    },
  })
  const out = Array.isArray(res) ? res[0]! : res
  if (!('output' in out)) throw new Error('budget build returned no bundle')
  const code = out.output.map((o) => (o.type === 'chunk' ? o.code : '')).join('')
  return gzipSync(code, { level: 9 }).length
}
