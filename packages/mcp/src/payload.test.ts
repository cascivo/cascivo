import { describe, expect, it } from 'vitest'
import { parseContextBundle } from './context.js'
import { parseIconCatalog } from './icons.js'
import { loadRegistry, parseRegistry, parseRegistryDirectory } from './registry.js'
import { parseMarketplaceCatalog } from './templates.js'
import { parseTokenCatalog } from './tokens.js'
import { parseVariantMatrix } from './variants.js'

describe('untrusted catalog payloads', () => {
  it('validates token entries and preserves unknown fields', () => {
    const valid = {
      generatedAt: 'now',
      count: 1,
      future: true,
      tokens: [
        {
          name: '--x',
          value: '1',
          layer: 'primitive',
          group: 'x',
          resolvedDefault: null,
          resolvesPerTheme: false,
        },
      ],
    }
    expect(parseTokenCatalog(valid)).toMatchObject({ future: true })
    expect(() =>
      parseTokenCatalog({
        ...valid,
        tokens: [{ ...valid.tokens[0], resolvesPerTheme: 'no' }],
      }),
    ).toThrow(/tokens\.0\.resolvesPerTheme/)
  })

  it('validates variant families and per-theme values', () => {
    const valid = { generatedAt: 'now', themes: ['light'], families: {}, tokens: [] }
    expect(parseVariantMatrix(valid)).toEqual(valid)
    expect(() => parseVariantMatrix({ ...valid, families: { accent: { base: 1 } } })).toThrow(
      /families\.accent\.base/,
    )
  })

  it('validates icon entries before search uses their fields', () => {
    const valid = { generatedFrom: 'test', count: 0, icons: [] }
    expect(parseIconCatalog(valid)).toEqual(valid)
    expect(() => parseIconCatalog({ ...valid, icons: [{ name: 'x' }] })).toThrow(
      /icons\.0\.pascalName/,
    )
  })

  it('validates marketplace templates and facets', () => {
    const valid = {
      generatedAt: 'now',
      templates: [],
      facets: { categories: [], frameworks: [], tags: [] },
    }
    expect(parseMarketplaceCatalog(valid)).toEqual(valid)
    expect(() =>
      parseMarketplaceCatalog({ ...valid, facets: { ...valid.facets, tags: 'all' } }),
    ).toThrow(/facets\.tags/)
  })

  it('accepts context anti-patterns without an alternative and checks nested records', () => {
    const valid = {
      generatedAt: 'now',
      tagline: 'test',
      authoringRules: [],
      tokenCatalogUrl: '/tokens.json',
      components: [
        {
          name: 'Modal',
          category: 'overlay',
          description: 'Dialog',
          intent: {
            whenToUse: [],
            whenNotToUse: [],
            antiPatterns: [{ bad: 'Wrong', why: 'Reason' }],
            related: [],
          },
          contextUrl: '/context/modal.md',
        },
      ],
    }
    expect(parseContextBundle(valid).components[0]?.intent.antiPatterns[0]?.good).toBeUndefined()
    expect(() =>
      parseContextBundle({
        ...valid,
        components: [{ ...valid.components[0], contextUrl: 42 }],
      }),
    ).toThrow(/components\.0\.contextUrl/)
  })

  it('validates the real registry and rejects malformed nested manifest fields', () => {
    const valid = loadRegistry()
    expect(parseRegistry(valid).components.length).toBeGreaterThan(0)
    const malformed = structuredClone(valid)
    malformed.components[0]!.meta.props[0]!.required = 'yes' as unknown as boolean
    expect(() => parseRegistry(malformed)).toThrow(/components\.0\.meta\.props\.0\.required/)
  })

  it('validates every registry directory entry', () => {
    const valid = [{ namespace: '@acme', name: 'Acme', registryUrl: 'https://acme.test/r' }]
    expect(parseRegistryDirectory(valid)).toEqual(valid)
    expect(() => parseRegistryDirectory([{ ...valid[0], verified: 'yes' }])).toThrow(/0\.verified/)
  })
})
