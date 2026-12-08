import { describe, expect, it } from 'vitest'
import { loadContext } from './context.js'
import { loadRegistry } from './registry.js'
import { RENDERABLE } from './grammar.js'
import { scaffoldView } from './scaffold-view.js'
import { withRegistryHints } from './select.js'

const registry = loadRegistry()
const candidates = withRegistryHints((await loadContext()).components, registry)

const picked = (description: string, withContext = true) =>
  scaffoldView({ description }, registry, withContext ? candidates : undefined).config.view.regions[
    'main'
  ]!.map((n) => n.component)

describe('scaffoldView', () => {
  it.each(['an admin dashboard with stats', 'a settings form', 'a sign-in page'])(
    'returns a valid view of renderable components for "%s"',
    (description) => {
      const { config, errors } = scaffoldView({ description }, registry, candidates)
      expect(errors).toEqual([])
      for (const node of Object.values(config.view.regions).flat()) {
        expect(RENDERABLE.has(node.component), node.component).toBe(true)
      }
    },
  )

  it('emits only fields a ViewConfig has', () => {
    const { config } = scaffoldView({ description: 'dashboard' }, registry)
    expect(Object.keys(config.view)).toEqual(['regions'])
  })
})

// M2: the picks come from the select_component ranking, not the first four alphabetical tag hits
// ("a login form" and "settings page" both gave Button/Checkbox/CheckboxCard/DatePicker).
describe('scaffoldView golden descriptions', () => {
  it('"a login form" picks text input and a button, not a date picker', () => {
    const names = picked('a login form')
    expect(names).toContain('Input')
    expect(names).toContain('Button')
    expect(names).not.toContain('DatePicker')
  })

  it('"settings page" picks settings controls', () => {
    const names = picked('settings page')
    expect(names.some((n) => ['Toggle', 'Select', 'Checkbox', 'Slider'].includes(n))).toBe(true)
    expect(names).not.toContain('DatePicker')
  })

  it('"dashboard" picks metric and data-display components', () => {
    const names = picked('dashboard')
    expect(names.some((n) => ['Stat', 'Card', 'DataTable', 'Progress'].includes(n))).toBe(true)
  })

  it('gives the three descriptions different scaffolds', () => {
    const views = ['a login form', 'settings page', 'dashboard'].map((d) => picked(d).join(','))
    expect(new Set(views).size).toBe(3)
  })

  it('ranks a description with no archetype', () => {
    expect(picked('checkout')[0]).toBe('Steps')
    // Without the context bundle the ranking still runs on registry names, tags and descriptions.
    expect(picked('checkout', false)).toContain('Steps')
  })

  it('returns a hint instead of a filler component when nothing matches', () => {
    const { config, errors, hint } = scaffoldView({ description: 'zzz qqq' }, registry, candidates)
    expect(config.view.regions['main']).toEqual([])
    expect(errors).toEqual([])
    expect(hint).toMatch(/components/)
  })
})
