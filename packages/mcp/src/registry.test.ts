import { describe, expect, it } from 'vitest'
import {
  getComponent,
  listComponents,
  loadRegistry,
  notFoundMessage,
  rankComponents,
  resolveName,
  searchComponents,
  suggestComponentNames,
  summarizeComponent,
  type Registry,
} from './registry.js'

const registry: Registry = {
  version: '0.0.0',
  generatedAt: '2026-06-09',
  components: [
    {
      name: 'button',
      description: 'Triggers an action or event',
      category: 'inputs',
      version: '0.0.0',
      files: ['https://example.com/button/button.tsx'],
      dependencies: ['@cascivo/core'],
      tags: ['action', 'form', 'interactive'],
      meta: {
        name: 'Button',
        description: 'Triggers an action or event',
        category: 'inputs',
        states: ['idle', 'loading'],
        variants: ['primary', 'secondary'],
        sizes: ['sm', 'md', 'lg'],
        props: [{ name: 'variant', type: 'string', required: false }],
        tokens: ['--cascivo-color-accent'],
        accessibility: { role: 'button', wcag: 'AA', keyboard: ['Enter', 'Space'] },
        examples: [{ title: 'Primary', code: '<Button>Click</Button>' }],
        dependencies: ['@cascivo/core'],
        tags: ['action', 'form', 'interactive'],
      },
    },
    {
      name: 'alert',
      description: 'Highlights a short, important message inline',
      category: 'display',
      version: '0.0.0',
      files: [],
      dependencies: [],
      tags: ['notification', 'feedback'],
      meta: {
        name: 'Alert',
        description: 'Highlights a short, important message inline',
        category: 'display',
        states: [],
        variants: ['info', 'success'],
        sizes: [],
        props: [],
        tokens: [],
        accessibility: { role: 'alert', wcag: 'AA', keyboard: [] },
        examples: [],
        dependencies: ['@cascivo/core'],
        tags: ['notification', 'feedback'],
      },
    },
  ],
}

describe('listComponents', () => {
  it('returns all manifests by default', () => {
    expect(listComponents(registry).map((m) => m.name)).toEqual(['Button', 'Alert'])
  })

  it('filters by category', () => {
    expect(listComponents(registry, 'display').map((m) => m.name)).toEqual(['Alert'])
    expect(listComponents(registry, 'overlay')).toEqual([])
  })
})

/**
 * A component the caller knows by the name every other system uses. An agent asking for
 * `Switch` should be answered with `Toggle`, not told it does not exist (2026-08-21 report
 * item 3).
 */
const aliased = {
  ...registry,
  components: [
    ...registry.components,
    {
      name: 'toggle',
      description: 'A control that flips between two states',
      category: 'inputs',
      version: '0.0.0',
      files: [],
      aliases: ['Switch', 'switch'],
      dependencies: [],
      tags: ['form'],
      meta: {
        name: 'Toggle',
        description: 'A control that flips between two states',
        category: 'inputs',
        states: [],
        variants: [],
        sizes: [],
        props: [],
        tokens: [],
        accessibility: { role: 'switch', wcag: '2.2-AA', keyboard: [] },
        examples: [],
        dependencies: [],
        tags: ['form'],
      },
    },
  ],
}

describe('foreign-name resolution', () => {
  it('getComponent answers a peer system name', () => {
    expect(getComponent(aliased, 'Switch')?.name).toBe('Toggle')
    expect(getComponent(aliased, 'switch')?.name).toBe('Toggle')
  })

  it('searchComponents matches a foreign name exactly, not as a substring', () => {
    expect(searchComponents(aliased, 'Switch').map((m) => m.name)).toEqual(['Toggle'])
    // A prefix of the alias must NOT match — a foreign name is a whole concept, not a
    // substring to rank on, or one letter would drag in every aliased component.
    expect(searchComponents(aliased, 'swi').map((m) => m.name)).not.toContain('Toggle')
  })
})

describe('getComponent', () => {
  it('finds by registry name (case-insensitive)', () => {
    expect(getComponent(registry, 'Button')?.name).toBe('Button')
    expect(getComponent(registry, 'button')?.props).toHaveLength(1)
  })

  it('returns undefined for unknown names', () => {
    expect(getComponent(registry, 'nope')).toBeUndefined()
  })
})

describe('searchComponents', () => {
  it('matches name, tag, or description', () => {
    expect(searchComponents(registry, 'action').map((m) => m.name)).toEqual(['Button'])
    expect(searchComponents(registry, 'message').map((m) => m.name)).toEqual(['Alert'])
    expect(searchComponents(registry, 'feedback').map((m) => m.name)).toEqual(['Alert'])
  })

  it('returns empty for blank or unmatched queries', () => {
    expect(searchComponents(registry, '   ')).toEqual([])
    expect(searchComponents(registry, 'zzz')).toEqual([])
  })
})

describe('rankComponents', () => {
  it('ranks a name match above a tag or description match', () => {
    expect(rankComponents(registry, 'button').map((c) => c.meta.name)).toEqual(['Button'])
    expect(rankComponents(registry, 'action').map((c) => c.meta.name)).toEqual(['Button'])
  })

  it('matches on word boundaries only', () => {
    expect(rankComponents(registry, 'ction')).toEqual([])
  })

  it('returns nothing for a blank query', () => {
    expect(rankComponents(registry, '  ')).toEqual([])
  })

  it('scores each token when the whole phrase matches nothing', () => {
    expect(rankComponents(registry, 'the feedback for an action').map((c) => c.meta.name)).toEqual([
      'Alert',
      'Button',
    ])
  })

  it('ignores a query made only of stopwords', () => {
    expect(rankComponents(registry, 'the and for with')).toEqual([])
  })
})

// M1 + L3 goldens against the real registry: multi-word intents used to return [].
describe('rankComponents golden queries (real registry)', () => {
  const real = loadRegistry()
  const top = (query: string, n = 3) =>
    rankComponents(real, query)
      .slice(0, n)
      .map((c) => c.meta.name)

  it.each([
    ['form validation', ['Form', 'Field']],
    ['table pagination', ['DataTable', 'Pagination']],
    ['dark mode', ['Toggle', 'BrightnessControl']],
  ])('"%s" is non-empty with one of %j in the top 3', (query, expected) => {
    const names = top(query)
    expect(
      names.some((n) => expected.includes(n)),
      names.join(', '),
    ).toBe(true)
  })

  it.each([
    ['autocomplete search input', ['Combobox']],
    ['choose one option from a list', ['Select', 'Radio']],
    ['tooltip on hover', ['Tooltip']],
  ])('"%s" → %j first', (query, expected) => {
    expect(expected).toContain(top(query, 1)[0])
  })

  it('keeps a whole-phrase match above token matches', () => {
    expect(top('date picker', 1)).toEqual(['DatePicker'])
    expect(top('button', 1)).toEqual(['Button'])
  })
})

describe('suggestComponentNames', () => {
  it('suggests the closest names for a typo', () => {
    expect(suggestComponentNames(registry, 'buton')).toEqual(['Button'])
  })

  it('suggests nothing for a name far from every entry', () => {
    expect(suggestComponentNames(registry, 'zzzzzzzzzz')).toEqual([])
  })
})

describe('summarizeComponent', () => {
  it('keeps only the discovery fields', () => {
    const [button] = registry.components
    expect(Object.keys(summarizeComponent(button!)).sort()).toEqual([
      'category',
      'description',
      'name',
      'type',
    ])
  })
})

describe('resolveName', () => {
  const charts: Registry = {
    ...aliased,
    components: [
      ...aliased.components,
      {
        ...registry.components[0]!,
        name: 'chart/line-chart',
        type: 'chart',
        meta: { ...registry.components[0]!.meta, name: 'LineChart' },
      },
    ],
  }

  it.each([
    ['button', 'Button'],
    ['Button', 'Button'],
    ['  BUTTON ', 'Button'],
    ['line-chart', 'LineChart'],
    ['LineChart', 'LineChart'],
    ['chart/line-chart', 'LineChart'],
    ['charts/line-chart', 'LineChart'],
    ['line_chart', 'LineChart'],
    ['Switch', 'Toggle'],
  ])('%j → %s', (input, expected) => {
    expect(resolveName(charts, input)?.meta.name).toBe(expected)
  })

  it('returns undefined for an unknown or empty name', () => {
    expect(resolveName(charts, 'nope')).toBeUndefined()
    expect(resolveName(charts, '')).toBeUndefined()
    expect(resolveName(charts, '/')).toBeUndefined()
  })
})

describe('notFoundMessage', () => {
  it('names close matches, not the whole registry', () => {
    const message = notFoundMessage(registry, 'buton')
    expect(message).toBe('Component "buton" not found. Did you mean: Button?')
  })

  it('points at search when nothing is close', () => {
    expect(notFoundMessage(registry, 'zzzzzzzz')).toMatch(/search_components/)
  })
})
