// Site link-check (v49 T5, widened in C8). Asserts every literal internal href in
// `apps/site/src` resolves to something the deployed site actually serves, so a
// broken internal link fails CI instead of shipping a 404. External links are
// collected and reported but not pinged (network checks are flaky in CI).
//
// The check resolves against the REAL route table, not a prefix allow-list: an
// earlier version accepted any `/docs/...` path and only scanned the marketing
// folder, which let dead links like `/why` and `/llms/` ship. A path is valid if:
//   - it is a static marketing route (`ROUTES` in marketing/App.tsx, plus the
//     `/examples/<slug>` detail routes spread from DEMOS),
//   - it is a static docs route (`DOCS_ROUTES` in DocsApp.tsx),
//   - it is a dynamic route whose parameter names real data (registry component,
//     block, docs category; the rest are checked as prerendered pages in dist),
//   - it is a file in `apps/site/dist` (or `<path>/index.html` exists there),
//   - or it is a source path in `public/_redirects` (it 301s to a real page).
// Hence the site must be built first: dist is what the deploy serves.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const siteDir = join(root, 'apps/site')
const srcDir = join(siteDir, 'src')
const distDir = join(siteDir, 'dist')

// Served by a separate deploy (not in this app's dist), so it cannot be resolved here.
const DEPLOY_SERVED = new Set(['/storybook'])

if (!existsSync(join(distDir, 'index.html'))) {
  console.error(
    'landing-links: apps/site/dist is missing. Build the site first (`pnpm --filter @cascivo/site build`), then rerun.',
  )
  process.exit(1)
}

/** Literal `'<path>':` keys of the object literal declared as `const <name>`. */
function objectKeys(file: string, name: string): string[] {
  const src = readFileSync(file, 'utf8')
  const start = src.indexOf(`const ${name}`)
  if (start === -1) throw new Error(`landing-links: could not find ${name} in ${file}`)
  const end = src.indexOf('\n}', start)
  const block = src.slice(start, end === -1 ? undefined : end)
  return [...block.matchAll(/^\s*'(\/[A-Za-z0-9\-/]*)':/gm)].map((m) => m[1] ?? '')
}

function staticRoutes(): Set<string> {
  const routes = new Set<string>(DEPLOY_SERVED)
  for (const k of objectKeys(join(srcDir, 'marketing/App.tsx'), 'ROUTES')) routes.add(k)
  const demos = readFileSync(join(srcDir, 'marketing/pages/examples/data.ts'), 'utf8')
  for (const m of demos.matchAll(/detailHref:\s*'(\/[^']+)'/g)) routes.add(m[1] ?? '')
  for (const k of objectKeys(join(srcDir, 'DocsApp.tsx'), 'DOCS_ROUTES')) routes.add(k)
  return routes
}

interface RegistryEntry {
  name: string
}

function names(value: unknown): Set<string> {
  const out = new Set<string>()
  if (!Array.isArray(value)) return out
  for (const item of value as unknown[]) {
    if (item && typeof item === 'object' && typeof (item as RegistryEntry).name === 'string')
      out.add((item as RegistryEntry).name)
  }
  return out
}

const registry: unknown = JSON.parse(readFileSync(join(root, 'registry.json'), 'utf8'))
const registryObj = (registry && typeof registry === 'object' ? registry : {}) as Record<
  string,
  unknown
>
const componentNames = names(registryObj.components)
const blockNames = names(registryObj.blocks)
const categories = new Set(
  [
    ...(readFileSync(join(srcDir, 'data.ts'), 'utf8')
      .match(/CATEGORY_ORDER[^=]*=\s*\[([^\]]*)\]/)?.[1]
      ?.matchAll(/'([a-z-]+)'/g) ?? []),
  ].map((m) => m[1] ?? ''),
)

/** `_redirects` sources: exact paths, plus `/prefix/*` splats. */
function redirectSources(): { exact: Set<string>; prefixes: string[] } {
  const exact = new Set<string>()
  const prefixes: string[] = []
  const file = join(siteDir, 'public/_redirects')
  if (!existsSync(file)) return { exact, prefixes }
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const source = line.trim().split(/\s+/)[0] ?? ''
    if (!source.startsWith('/')) continue
    if (source.endsWith('*')) prefixes.push(source.slice(0, -1))
    else exact.add(source)
  }
  return { exact, prefixes }
}

const routes = staticRoutes()
const redirects = redirectSources()

function isFile(p: string): boolean {
  return existsSync(p) && statSync(p).isFile()
}

function inDist(path: string): boolean {
  const rel = path.replace(/^\/+/, '').replace(/\/+$/, '')
  if (rel === '') return isFile(join(distDir, 'index.html'))
  return isFile(join(distDir, rel)) || isFile(join(distDir, rel, 'index.html'))
}

/** Dynamic families whose parameter is checked against real data. */
function isDynamicRoute(path: string): boolean {
  const param = (prefix: string): string | undefined =>
    path.startsWith(prefix)
      ? decodeURIComponent(path.slice(prefix.length).replace(/\/+$/, ''))
      : undefined
  const component = param('/docs/components/')
  if (component !== undefined) return componentNames.has(component)
  const category = param('/docs/categories/')
  if (category !== undefined) return categories.has(category)
  const preview = param('/blocks/preview/')
  if (preview !== undefined) return blockNames.has(preview)
  const block = param('/blocks/')
  if (block !== undefined) return blockNames.has(block)
  return false
}

function resolves(href: string): boolean {
  const path = (href.split('#')[0] ?? '').split('?')[0] ?? ''
  if (path === '') return true // pure hash link on the current page
  const bare = path.length > 1 ? path.replace(/\/+$/, '') : path
  if (routes.has(bare)) return true
  if (isDynamicRoute(bare)) return true
  if (redirects.exact.has(path) || redirects.exact.has(bare)) return true
  if (redirects.prefixes.some((p) => path.startsWith(p))) return true
  // A trailing-slash directory link must have a real index page, not just a folder.
  return inDist(path)
}

function walk(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (
      ['.tsx', '.ts'].includes(extname(entry.name)) &&
      !entry.name.endsWith('.d.ts') &&
      !/\.(test|spec)\.tsx?$/.test(entry.name)
    )
      out.push(full)
  }
  return out
}

/** Literal hrefs: JSX attributes and `href:` object properties, no interpolation. */
function extractHrefs(src: string): string[] {
  const hrefs: string[] = []
  for (const m of src.matchAll(/href=(["'])([^"'`\n]*?)\1/g)) hrefs.push(m[2] ?? '')
  for (const m of src.matchAll(/href=\{\s*(["'`])([^"'`$\n]*?)\1\s*\}/g)) hrefs.push(m[2] ?? '')
  for (const m of src.matchAll(/\bhref:\s*(["'`])([^"'`$\n]*?)\1/g)) hrefs.push(m[2] ?? '')
  return hrefs
}

const files = walk(srcDir)
const broken: { file: string; href: string }[] = []
const external = new Set<string>()
let internalCount = 0

for (const file of files) {
  const src = readFileSync(file, 'utf8')
  for (const href of extractHrefs(src)) {
    if (/^https?:\/\//.test(href)) external.add(href)
    else if (href.startsWith('/') && !href.startsWith('//')) {
      internalCount++
      if (!resolves(href)) broken.push({ file: relative(root, file), href })
    }
    // mailto:, in-page anchors and relative hrefs are not statically resolvable here
  }
}

console.log(
  `landing-links: ${files.length} files, ${internalCount} internal hrefs checked against ` +
    `${routes.size} static routes + ${componentNames.size} components + ${blockNames.size} blocks ` +
    `+ dist; ${external.size} external targets (not pinged)`,
)

if (broken.length > 0) {
  for (const b of broken) console.error(`FAIL broken internal link: ${b.href}  (${b.file})`)
  console.error(`landing-links: ${broken.length} broken internal link(s)`)
  process.exit(1)
}
console.log('landing links OK')
