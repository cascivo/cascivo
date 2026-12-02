import { describe, expect, it } from 'vitest'
import { FRAGMENTS } from '../plan/fragments.ts'
import { COMPONENTS } from '../plan/registry.generated.ts'
import { BLOCKS } from './archetypes.generated.ts'
import { catalogue } from './index.ts'

const REQUIRED = [
  'landing',
  'pricing',
  'dashboard',
  'list',
  'detail',
  'settings',
  'auth',
  'onboarding',
  'empty',
  'article',
  'checkout',
]

describe('catalogue', () => {
  it('lists the required archetypes, each once', () => {
    const ids = catalogue().map((a) => a.id)
    expect(ids).toEqual(expect.arrayContaining(REQUIRED))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('keeps every archetype within 1 KB serialized', () => {
    for (const a of catalogue()) {
      expect(Buffer.byteLength(JSON.stringify(a)), a.id).toBeLessThanOrEqual(1024)
    }
  })

  it('gives every archetype the fields an agent plans from', () => {
    for (const a of catalogue()) {
      expect(a.keywords.length, a.id).toBeGreaterThan(3)
      expect(a.layout, a.id).toMatch(/^layout\//)
      expect(a.slots.length, a.id).toBeGreaterThan(0)
      expect(
        a.slots.some((s) => !s.optional),
        a.id,
      ).toBe(true)
      for (const state of [a.states.empty, a.states.loading, a.states.error]) {
        expect(state, a.id).not.toBe('')
      }
      expect(a.mobile.length, a.id).toBeGreaterThan(0)
      expect(a.a11y.length, a.id).toBeGreaterThan(0)
      expect(a.antiPatterns.length, a.id).toBeGreaterThan(1)
    }
  })

  it('fills every slot from registry names, and has a fragment for it', () => {
    const known = new Set(COMPONENTS.map((c) => c.name))
    for (const a of catalogue()) {
      for (const slot of a.slots) {
        expect(FRAGMENTS[slot.id], `${a.id}/${slot.id}`).toBeDefined()
        expect(slot.allow.length, `${a.id}/${slot.id}`).toBeGreaterThan(0)
        for (const name of slot.allow)
          expect(known.has(name), `${a.id}/${slot.id}: ${name}`).toBe(true)
      }
    }
  })

  it('returns the same object on every call', () => {
    expect(catalogue()).toBe(catalogue())
  })
})

describe('block mapping', () => {
  it('reconciles the three block sources under one id each', () => {
    const sources = Object.values(BLOCKS).map((b) => b.source)
    expect(new Set(sources).size).toBe(sources.length)
    expect(sources.some((s) => s.startsWith('packages/components/src/blocks/'))).toBe(true)
    expect(sources.some((s) => s.startsWith('packages/layouts/src/blocks/'))).toBe(true)
    expect(BLOCKS['pricing']).toEqual({
      registry: 'pricing',
      source: 'packages/components/src/blocks/pricing',
      recipe: 'block-pricing',
      archetypes: ['pricing'],
    })
    expect(BLOCKS['stats-cards']?.registry).toBe('block/stats-cards')
  })

  it('only names archetypes that exist, and archetypes only name mapped blocks', () => {
    const ids = new Set(catalogue().map((a) => a.id))
    const registry = new Set(Object.values(BLOCKS).map((b) => b.registry))
    for (const b of Object.values(BLOCKS))
      for (const a of b.archetypes) expect(ids.has(a)).toBe(true)
    for (const a of catalogue()) for (const b of a.blocks) expect(registry.has(b), b).toBe(true)
  })
})
