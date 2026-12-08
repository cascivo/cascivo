import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DOCS_STATIC_ROUTES, ROUTE_HEAD } from './seo'

/** `'/docs…':` keys of `const DOCS_ROUTES = { … }` in DocsApp.tsx (read as text: it imports the whole app). */
function docsRoutesKeys(): string[] {
  const source = readFileSync(join(import.meta.dirname, 'DocsApp.tsx'), 'utf8')
  const block = /const DOCS_ROUTES\b[^=]*=\s*\{([\s\S]*?)\n\}/.exec(source)
  if (!block) throw new Error('const DOCS_ROUTES not found in DocsApp.tsx')
  return [...(block[1] ?? '').matchAll(/'(\/docs[^']*)':/g)].map((m) => m[1] ?? '')
}

describe('static docs routes', () => {
  const routes = docsRoutesKeys()

  it('finds the known DOCS_ROUTES keys', () => {
    expect(routes).toContain('/docs')
    expect(routes).toContain('/docs/why')
  })

  // The build prerenders DOCS_STATIC_ROUTES (vite.config.ts prerenderPages); a route without a
  // ROUTE_HEAD entry gets no dist file and the static host answers it with a 404.
  it('every DOCS_ROUTES key has a ROUTE_HEAD entry, so it is prerendered', () => {
    const rel = (path: string) => (path === '/docs' ? '/' : path.replace(/^\/docs/, ''))
    expect(routes.filter((path) => !(rel(path) in ROUTE_HEAD))).toEqual([])
    const prerendered = new Set(DOCS_STATIC_ROUTES.map((r) => r.path))
    expect(routes.filter((path) => !prerendered.has(path))).toEqual([])
  })

  it('maps ROUTE_HEAD keys to absolute /docs paths', () => {
    expect(DOCS_STATIC_ROUTES.find((r) => r.path === '/docs')?.head).toBe(ROUTE_HEAD['/'])
    expect(DOCS_STATIC_ROUTES.find((r) => r.path === '/docs/why')?.head).toBe(ROUTE_HEAD['/why'])
  })
})
