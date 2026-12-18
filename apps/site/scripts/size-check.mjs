// Size gate for the docs, read statically from apps/site/dist (run after the site build):
//   1. registry.json is embedded in at most one emitted JS chunk, and that chunk is not part of
//      the component-page route (it belongs to the lazy API/keyboard/accessibility pages).
//   2. /docs/components/button weighs at most BUDGET_KB gzipped: the entry's static-import
//      closure and the CSS index.html links, plus the DocsApp and ComponentPage lazy chunks with
//      everything Vite preloads alongside them (their __vite__mapDeps lists, JS and CSS) and
//      those chunks' own static closures, plus the route HTML and button's /docs-data JSON.
//      That is the page's critical path: what it needs before its content renders.
// The chunks the page imports after rendering (the live preview with every demo, the Shiki
// highlighter) are "deferred": off the critical path, but they load on every component page, so
// they have their own, looser budget (DEFERRED_BUDGET_KB) that stops them growing unnoticed. Critical + deferred is calibrated
// against a Playwright load of the gzip-served dist (scripts/serve-gz.mjs, which also counts
// response headers, ~0.3 KB a request).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { htmlAssets, lazyImport, registryChunks, staticClosure } from './size-check-lib.mjs'

const BUDGET_KB = 300
// Measured 281.3 KB on 2026-12-08 (ComponentPreview with every demo + the Shiki highlighter). The cap
// sits just above it: a new demo dependency has to be argued for, not absorbed.
// 2026-12-18: 290.1 KB after the latest-stable dependency refresh (signals-core 1.15, shiki and
// preact patch releases); +1 KB for that, no new dependency.
const DEFERRED_BUDGET_KB = 291
const ROUTE = 'docs/components/button'
const HOPS = ['DocsApp', 'ComponentPage']
const DEFERRED = ['ComponentPreview', 'highlighter']

const dist = resolve(fileURLToPath(new URL('.', import.meta.url)), '../dist')
if (!existsSync(join(dist, 'index.html'))) {
  console.error('size:check: apps/site/dist/index.html is missing; build the site first.')
  process.exit(1)
}
const read = (p) => readFileSync(join(dist, p), 'utf8')
const gz = (p) => gzipSync(readFileSync(join(dist, p))).length
const kb = (n) => `${(n / 1024).toFixed(1)} KB`
const failures = []

// 1. One registry chunk at most.
const jsFiles = readdirSync(join(dist, 'assets'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => `assets/${f}`)
const withRegistry = registryChunks(jsFiles, read)
console.log(`registry.json chunks: ${withRegistry.length} ${withRegistry.join(', ')}`)
if (withRegistry.length > 1) {
  failures.push(`registry.json is embedded in ${withRegistry.length} chunks (max 1)`)
}

// 2. Route weight.
const { scripts, styles } = htmlAssets(read('index.html'))
const entry = scripts[0]
if (!entry) {
  console.error('size:check: no <script type="module"> in dist/index.html')
  process.exit(1)
}
const files = new Map() // path -> reason
const add = (path, why) => {
  if (!files.has(path)) files.set(path, why)
}
for (const css of styles) add(css, 'index.html')
let frontier = staticClosure(entry, read)
for (const f of frontier) add(f, 'entry')
for (const hop of HOPS) {
  const found = frontier.map((f) => lazyImport(read(f), hop)).find(Boolean)
  if (!found) {
    failures.push(`no lazy import of ${hop} found from ${frontier.length} chunks`)
    break
  }
  const next = staticClosure(found.file, read)
  for (const f of next) add(f, hop)
  for (const dep of found.deps) {
    if (dep.endsWith('.js')) for (const f of staticClosure(dep, read)) add(f, hop)
    else add(dep, hop)
  }
  frontier = next
}
const html = existsSync(join(dist, ROUTE, 'index.html')) ? `${ROUTE}/index.html` : 'index.html'
add(html, 'html')
const json = 'docs-data/components/button.json'
if (existsSync(join(dist, json))) add(json, 'data')
else failures.push(`${json} is missing`)

const rows = [...files].map(([path, why]) => ({ path, why, size: gz(path) }))
rows.sort((a, b) => b.size - a.size)
const total = rows.reduce((s, r) => s + r.size, 0)
const by = (pred) => rows.filter(pred).reduce((s, r) => s + r.size, 0)
console.log(
  `/${ROUTE}: ${kb(total)} gz in ${rows.length} files ` +
    `(js ${kb(by((r) => r.path.endsWith('.js')))}, css ${kb(by((r) => r.path.endsWith('.css')))}, ` +
    `other ${kb(by((r) => !/\.(js|css)$/.test(r.path)))}); budget ${BUDGET_KB} KB`,
)
for (const r of rows.slice(0, 15)) {
  console.log(`  ${kb(r.size).padStart(9)}  ${r.why.padEnd(13)} ${r.path}`)
}
if (rows.length > 15) console.log(`  … ${rows.length - 15} more`)
for (const r of rows) {
  if (withRegistry.includes(r.path)) failures.push(`the route loads the registry chunk ${r.path}`)
}
// Deferred: lazy chunks the route's own code imports once it has rendered.
const deferred = new Map()
for (const name of DEFERRED) {
  const found = [...files.keys()]
    .filter((f) => f.endsWith('.js'))
    .map((f) => lazyImport(read(f), name))
    .find(Boolean)
  if (!found) {
    failures.push(`no lazy import of ${name} found in the route's chunks`)
    continue
  }
  const all = [...staticClosure(found.file, read)]
  for (const dep of found.deps) {
    if (dep.endsWith('.js')) all.push(...staticClosure(dep, read))
    else all.push(dep)
  }
  for (const f of all) if (!files.has(f) && !deferred.has(f)) deferred.set(f, gz(f))
}
const deferredTotal = [...deferred.values()].reduce((s, n) => s + n, 0)
console.log(
  `deferred (after first render; budget ${DEFERRED_BUDGET_KB} KB): ${kb(deferredTotal)} in ${deferred.size} files ` +
    `(${DEFERRED.join(', ')}); critical + deferred ${kb(total + deferredTotal)} in ` +
    `${rows.length + deferred.size} files`,
)

if (total > BUDGET_KB * 1024) failures.push(`/${ROUTE} is ${kb(total)} gz (budget ${BUDGET_KB} KB)`)
if (deferredTotal > DEFERRED_BUDGET_KB * 1024) {
  failures.push(`deferred chunks are ${kb(deferredTotal)} gz (budget ${DEFERRED_BUDGET_KB} KB)`)
}

if (failures.length > 0) {
  for (const f of failures) console.error(`size:check: ${f}`)
  process.exit(1)
}
console.log('size:check: ok')
