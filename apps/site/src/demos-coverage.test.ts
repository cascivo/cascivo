import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// ComponentPage previews `demos[name]` for every type except charts, which use
// `chartDemos[bare name]` (see pages/components/ComponentPreview.tsx). The demo maps import TSX
// components, so the keys are read from source text instead of importing them into node.

const here = import.meta.dirname
const read = (p: string) => readFileSync(resolve(here, p), 'utf8')

function mapKeys(src: string, marker: string): Set<string> {
  const body = src.slice(src.indexOf(marker))
  return new Set(
    [...body.matchAll(/^ {2}(?:'([^']+)'|([A-Za-z0-9_]+)):/gm)].map((m) => m[1] ?? m[2] ?? ''),
  )
}

const demoKeys = mapKeys(read('demos.tsx'), 'export const demos')
const chartKeys = mapKeys(read('chart-demos.tsx'), 'export const chartDemos')

/**
 * Registry entries with no inline preview on their component page, each with the reason.
 * Add a demo and delete the entry rather than growing this list.
 */
const DEMO_EXEMPT: Record<string, string> = {
  // Position: fixed to the viewport and display:none from 64rem up, so on a desktop docs page
  // an inline preview would render nothing.
  dock: 'viewport-fixed mobile bottom bar, hidden on wide viewports',
  // Layout primitives, blocks and sections are whole-page compositions; the /docs/layouts gallery
  // previews a subset (layout-previews.tsx) and the rest are copy-paste source only.
  'layout/*': 'page-level layout primitives; gallery at /docs/layouts',
  'block/*': 'whole-page blocks; gallery at /docs/layouts',
  'section/*': 'marketing page sections; gallery at /docs/layouts',
  // The flow editor needs a sized canvas and its own graph state; documented on its own pages.
  'flow/*': 'node-graph canvas parts need a composed flow, shown on the flow docs',
  // Heavy third-party editor surfaces, not worth loading in every preview chunk.
  'editor/*': 'code editor surfaces',
  // Needs a Sankey dataset-specific layout; follow-up.
  'chart/sankey': 'no chart-demos entry yet',
}

function exempt(name: string): boolean {
  if (name in DEMO_EXEMPT) return true
  const slash = name.indexOf('/')
  return slash > 0 && `${name.slice(0, slash)}/*` in DEMO_EXEMPT
}

describe('component page previews', () => {
  const registry = JSON.parse(read('../../../registry.json')) as {
    components: { name: string; type?: string }[]
  }

  it('every registry entry has a demo or an explicit exemption', () => {
    const missing = registry.components
      .filter((e) => {
        const has = e.name.startsWith('chart/')
          ? chartKeys.has(e.name.slice('chart/'.length))
          : demoKeys.has(e.name)
        return !has && !exempt(e.name)
      })
      .map((e) => e.name)
    expect(missing).toEqual([])
  })

  it('exemptions are not stale (the entry exists and still has no demo)', () => {
    const names = new Set(registry.components.map((e) => e.name))
    for (const key of Object.keys(DEMO_EXEMPT)) {
      if (key.endsWith('/*')) {
        expect([...names].some((n) => n.startsWith(key.slice(0, -1)))).toBe(true)
      } else {
        expect(names.has(key)).toBe(true)
        expect(demoKeys.has(key) || chartKeys.has(key.replace('chart/', ''))).toBe(false)
      }
    }
  })
})
