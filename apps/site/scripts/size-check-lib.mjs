// Helpers for size-check.mjs: read the emitted chunk graph of apps/site/dist without a browser.
// Vite/Rolldown output shapes relied on (checked by size-check-lib.test.ts):
//   - static imports:   import{a as b}from"./x-HASH.js"   /   import"./x-HASH.js"
//   - lazy imports:     import(`./x-HASH.js`) ... ,__vite__mapDeps([3,1,2])
//   - the dep table:    __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/a.js","assets/b.css"])))
//     Vite preloads every listed file (JS and CSS) alongside the lazy chunk, so a mapDeps list
//     is the lazy chunk's real cost.

/** Relative static-import specifiers of a chunk (`./x.js`), in order, without duplicates. */
export function staticImports(code) {
  const out = new Set()
  const re = /(?:\bfrom\s*|\bimport\s*)["'](\.\.?\/[^"'`]+\.js)["']/g
  for (const m of code.matchAll(re)) out.add(m[1])
  return [...out]
}

/** The `m.f=[...]` dep table of a chunk (paths relative to dist, e.g. `assets/x.js`), or []. */
export function mapDepsTable(code) {
  const m = /m\.f=(\[[^\]]*\])/.exec(code)
  if (!m) return []
  const parsed = JSON.parse(m[1])
  return Array.isArray(parsed) ? parsed.filter((p) => typeof p === 'string') : []
}

/**
 * The lazy import of the chunk whose file name starts with `<name>-` (e.g. `DocsApp`) inside
 * `code`: its file (relative to dist) and the deps Vite preloads with it.
 * Returns null when `code` has no such import.
 */
export function lazyImport(code, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(
    `import\\(\\s*[\`"'](\\./${escaped}-[A-Za-z0-9_-]+\\.js)[\`"']\\s*\\)` +
      `[^]{0,200}?__vite__mapDeps\\(\\[([0-9,]*)\\]\\)`,
  )
  const m = re.exec(code)
  if (!m) {
    const bare = new RegExp(`import\\(\\s*[\`"'](\\./${escaped}-[A-Za-z0-9_-]+\\.js)[\`"']`).exec(
      code,
    )
    return bare ? { file: `assets/${bare[1].slice(2)}`, deps: [] } : null
  }
  const table = mapDepsTable(code)
  const deps = m[2]
    .split(',')
    .filter(Boolean)
    .map((i) => table[Number(i)])
    .filter((p) => typeof p === 'string')
  return { file: `assets/${m[1].slice(2)}`, deps }
}

/**
 * Every JS file reachable from `start` through static imports (start included), as paths
 * relative to dist. `read(path)` returns a file's text. Dynamic imports are not followed.
 */
export function staticClosure(start, read) {
  const seen = new Set()
  const queue = [start]
  while (queue.length > 0) {
    const file = queue.shift()
    if (seen.has(file)) continue
    seen.add(file)
    const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : ''
    for (const spec of staticImports(read(file))) {
      queue.push(normalize(dir + spec))
    }
  }
  return [...seen]
}

/** `assets/./x.js` → `assets/x.js`, `assets/sub/../x.js` → `assets/x.js`. */
export function normalize(path) {
  const parts = []
  for (const part of path.split('/')) {
    if (part === '.' || part === '') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return parts.join('/')
}

/** `<script type="module" src>` and `<link rel="stylesheet" href>` of an HTML shell. */
export function htmlAssets(html) {
  const scripts = [...html.matchAll(/<script[^>]*type="module"[^>]*src="\/?([^"]+)"/g)].map(
    (m) => m[1],
  )
  const styles = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/?([^"]+)"/g)]
    .map((m) => m[1])
    .filter((href) => !/^https?:/.test(href))
  return { scripts, styles }
}

/**
 * How many of `files` carry the registry: a chunk embedding registry.json repeats every
 * component's `"whenNotToUse"` key; a chunk that only reads the field names it a handful of times.
 */
export function registryChunks(files, read, threshold = 20) {
  return files.filter((f) => {
    const code = read(f)
    let count = 0
    let at = code.indexOf('whenNotToUse')
    while (at !== -1 && count < threshold) {
      count++
      at = code.indexOf('whenNotToUse', at + 1)
    }
    return count >= threshold
  })
}
