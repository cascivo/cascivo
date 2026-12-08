// Every sitemap URL must be a real file in the build: the static host (Cloudflare) has no SPA
// fallback, so a <loc> without a dist file is served as an HTTP 404 to crawlers.
// Run after the build: `pnpm --filter @cascivo/site sitemap:check`.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ORIGIN = 'https://cascivo.com'
const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const sitemapPath = join(dist, 'sitemap.xml')

if (!existsSync(sitemapPath)) {
  console.error(
    `sitemap:check: ${sitemapPath} not found. Build the site first (vp run @cascivo/site#build).`,
  )
  process.exit(1)
}

const isFile = (p) => existsSync(p) && statSync(p).isFile()
const locs = [...readFileSync(sitemapPath, 'utf8').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(
  (m) => m[1],
)

const missing = []
for (const loc of locs) {
  if (!loc.startsWith(ORIGIN)) {
    missing.push(`${loc} (not on ${ORIGIN})`)
    continue
  }
  const rel = decodeURIComponent(new URL(loc).pathname).replace(/^\/+|\/+$/g, '')
  const candidates =
    rel === '' ? [join(dist, 'index.html')] : [join(dist, rel, 'index.html'), join(dist, rel)]
  if (!candidates.some(isFile)) missing.push(`/${rel}`)
}

if (locs.length === 0) {
  console.error(`sitemap:check: no <loc> entries in ${sitemapPath}.`)
  process.exit(1)
}
if (missing.length > 0) {
  console.error(
    `sitemap:check: ${missing.length} of ${locs.length} sitemap URL(s) have no file in dist ` +
      `(the static host serves them as 404):\n${missing.map((m) => `  ${m}`).join('\n')}`,
  )
  process.exit(1)
}
console.log(`sitemap:check: all ${locs.length} sitemap URLs have a file in dist.`)
