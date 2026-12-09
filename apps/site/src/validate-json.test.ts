import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  type Guard,
  isBoundariesFile,
  isBreakingChanges,
  isContextFile,
  isIconsCatalog,
  isMarketplaceCatalog,
  isParityReport,
  isRegistriesJson,
  isRegistryV2,
  isSimplicity,
  isSpecsFile,
  isTokensCatalog,
  parseWith,
} from './validate-json'

// The real payloads the pages fetch, so a generator change that breaks a guard fails here.
const publicJson = (path: string): unknown =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, '../public', path), 'utf8'))

interface Case {
  name: string
  guard: Guard<unknown>
  fixture: string
  invalid: unknown
}

const cases: Case[] = [
  {
    name: 'isBreakingChanges',
    guard: isBreakingChanges,
    fixture: 'breaking-changes.json',
    invalid: {
      generatedAt: 'x',
      description: 'x',
      packages: [
        { name: 'a', version: '1', releases: [{ version: '1', level: 'patch', notes: [] }] },
      ],
    },
  },
  {
    name: 'isRegistriesJson',
    guard: isRegistriesJson,
    fixture: 'r/registries.json',
    invalid: { schemaVersion: 1, registries: [{ namespace: '@x', name: 'x', tags: 'nope' }] },
  },
  {
    name: 'isIconsCatalog',
    guard: isIconsCatalog,
    fixture: 'icons.catalog.json',
    invalid: {
      count: 1,
      icons: [{ name: 'x', pascalName: 'X', category: 'c', tags: [], svg: '' }],
    },
  },
  {
    name: 'isMarketplaceCatalog',
    guard: isMarketplaceCatalog,
    fixture: 'marketplace.json',
    invalid: { generatedAt: 'x', templates: [], facets: { categories: [], frameworks: [] } },
  },
  {
    name: 'isParityReport',
    guard: isParityReport,
    fixture: 'parity.json',
    invalid: { generatedAt: 'x', competitors: { shadcn: { total: 1, rows: [] } } },
  },
  {
    name: 'isSimplicity',
    guard: isSimplicity,
    fixture: 'simplicity.json',
    invalid: {
      components: [{ name: 'x', label: 'X', primitive: 'p', loc: '10', files: 1, deps: 0 }],
    },
  },
  {
    name: 'isTokensCatalog',
    guard: isTokensCatalog,
    fixture: 'tokens.catalog.json',
    invalid: {
      generatedAt: 'x',
      count: 1,
      tokens: [
        {
          name: '--x',
          value: '1',
          layer: 'bogus',
          group: 'g',
          resolvedDefault: null,
          resolvesPerTheme: false,
        },
      ],
    },
  },
  {
    name: 'isContextFile',
    guard: isContextFile,
    fixture: 'context.json',
    invalid: {
      components: [{ name: 'x', category: 'c', description: 'd', intent: { whenToUse: 'all' } }],
    },
  },
  {
    name: 'isBoundariesFile',
    guard: isBoundariesFile,
    fixture: 'boundaries.json',
    invalid: { global: { strict: [], flexible: [] }, perComponent: { button: [{ area: 'a' }] } },
  },
  {
    name: 'isSpecsFile',
    guard: isSpecsFile,
    fixture: 'specs.json',
    invalid: { specs: [{ id: 1, title: 't' }] },
  },
  {
    name: 'isRegistryV2',
    guard: isRegistryV2,
    fixture: 'r/registry.json',
    invalid: { items: [{ meta: { name: 'x', props: [{ type: 'string' }] } }] },
  },
]

describe('fetched JSON guards', () => {
  for (const c of cases) {
    it(`${c.name} accepts the real ${c.fixture}`, () => {
      expect(c.guard(publicJson(c.fixture))).toBe(true)
    })

    it(`${c.name} rejects a malformed payload`, () => {
      expect(c.guard(c.invalid)).toBe(false)
      expect(c.guard(null)).toBe(false)
      expect(c.guard([])).toBe(false)
    })
  }
})

describe('parseWith', () => {
  it('returns the narrowed value when the guard passes', () => {
    const raw: unknown = { components: [] }
    expect(parseWith(raw, isSimplicity, 'simplicity.json')).toEqual({ components: [] })
  })

  it('throws a named error when the guard fails', () => {
    expect(() => parseWith({ components: 'x' }, isSimplicity, 'simplicity.json')).toThrow(
      'simplicity.json: unexpected shape',
    )
  })
})
