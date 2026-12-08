import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { parseRegistryEntry } from './component-data'
import { buildDocsIndex, buildSearchKeywords } from './docs-index-build'
import type { RegistryEntry } from './registry-types'

const registry: unknown = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../../registry.json'), 'utf8'),
)
const entries: RegistryEntry[] = (
  typeof registry === 'object' &&
  registry !== null &&
  'components' in registry &&
  Array.isArray(registry.components)
    ? registry.components
    : []
).flatMap((raw: unknown) => {
  const entry = parseRegistryEntry(raw)
  return entry ? [entry] : []
})

describe('buildDocsIndex', () => {
  const index = buildDocsIndex(entries)

  it('has one row per registry entry with the display fields', () => {
    expect(index).toHaveLength(entries.length)
    const button = index.find((e) => e.name === 'button')
    expect(button).toMatchObject({
      name: 'button',
      type: 'component',
      category: 'inputs',
      title: 'Button',
    })
    expect(button?.description.length).toBeGreaterThan(10)
    expect(index.find((e) => e.name === 'chart/area-chart')?.type).toBe('chart')
  })

  it('stays slim: no props, examples or other per-page detail', () => {
    expect(Object.keys(index[0] ?? {}).sort()).toEqual(
      ['category', 'description', 'name', 'tags', 'title', 'type'].sort(),
    )
    // It is statically imported by every docs route; the whole registry is ~250 KB gz.
    expect(gzipSync(JSON.stringify(index)).length).toBeLessThan(16 * 1024)
  })
})

describe('buildSearchKeywords', () => {
  const keywords = buildSearchKeywords(entries)

  it('carries prop names, variants and sizes', () => {
    const button = keywords['button'] ?? ''
    expect(button.split(' ')).toEqual(expect.arrayContaining(['variant', 'primary', 'disabled']))
  })

  it('carries the naming aliases', () => {
    expect(keywords['layout/flex']).toContain('hstack')
    expect(keywords['layout/section']).toContain('container')
  })
})
