import { describe, expect, it } from 'vitest'
import type { ViewGrammar } from './grammar.js'
import { validateView } from './validate.js'

const NAMES = new Set(['Input', 'Button', 'Badge'])

const view = (node: unknown, state?: Record<string, unknown>) =>
  validateView({ ...(state ? { state } : {}), view: { regions: { main: [node] } } }, NAMES)

describe('mcp validateView — $state', () => {
  it('accepts a $state read bound to a declared key', () => {
    const { valid } = view({ component: 'Input', bind: { value: '$state.q' } }, { q: '' })
    expect(valid).toBe(true)
  })

  it('accepts $state.set and $state.toggle writers', () => {
    const { valid } = view(
      {
        component: 'Input',
        events: { onChange: '$state.set.q', onClear: '$state.toggle.open' },
      },
      { q: '', open: false },
    )
    expect(valid).toBe(true)
  })

  it('rejects a $state ref to an undeclared key', () => {
    const { valid, errors } = view(
      { component: 'Input', bind: { value: '$state.nope' } },
      { q: '' },
    )
    expect(valid).toBe(false)
    expect(errors[0]?.message).toContain('Unknown state key "nope"')
  })

  it('rejects $state.toggle on a non-boolean key', () => {
    const { valid, errors } = view(
      { component: 'Button', events: { onClick: '$state.toggle.q' } },
      { q: '' },
    )
    expect(valid).toBe(false)
    expect(errors[0]?.message).toContain('requires a boolean initial value')
  })

  it('rejects a bind ref that is neither $data nor $state', () => {
    const { valid, errors } = view({ component: 'Input', bind: { value: 'query' } })
    expect(valid).toBe(false)
    expect(errors[0]?.message).toContain('$data.')
  })

  it('rejects a non-primitive state value', () => {
    const { valid, errors } = validateView(
      { state: { bad: { x: 1 } }, view: { regions: { main: [] } } },
      NAMES,
    )
    expect(valid).toBe(false)
    expect(errors[0]?.path).toBe('state.bad')
  })
})

describe('mcp validateView — vocabulary', () => {
  it('reports a real but unrenderable component as such, not as unknown', () => {
    const { valid, errors } = validateView(
      { view: { regions: { main: [{ component: 'Stat' }] } } },
      NAMES,
      new Set(['Stat']),
    )
    expect(valid).toBe(false)
    expect(errors[0]?.message).toContain('cannot render it')
  })

  it('still suggests a near name for a typo', () => {
    const { errors } = validateView(
      { view: { regions: { main: [{ component: 'Buton' }] } } },
      NAMES,
    )
    expect(errors[0]?.message).toContain('Did you mean "Button"?')
  })
})

// M3: props are checked against the bound vocabulary (buildGrammar) when one is given.
describe('mcp validateView — props against the grammar', () => {
  const grammar: ViewGrammar = {
    components: [
      {
        name: 'Button',
        category: 'inputs',
        variants: [],
        sizes: [],
        props: [
          { name: 'disabled', required: false, type: 'boolean' },
          {
            name: 'variant',
            required: false,
            type: "'primary' | 'secondary'",
            enum: ['primary', 'secondary'],
          },
        ],
      },
    ],
  }
  const check = (props: Record<string, unknown>, component = 'Button') =>
    validateView({ view: { regions: { main: [{ component, props }] } } }, NAMES, undefined, grammar)

  it('accepts a valid enum value and a known prop', () => {
    expect(check({ variant: 'secondary', disabled: true })).toEqual({ valid: true, errors: [] })
  })

  it('rejects a bad enum value and lists the valid ones', () => {
    const { valid, errors } = check({ variant: 'bogus' })
    expect(valid).toBe(false)
    expect(errors).toEqual([
      {
        path: 'view.regions.main[0].props.variant',
        message: 'Invalid value "bogus" for Button.variant. Valid values: primary, secondary.',
      },
    ])
  })

  it('accepts a translation ref for an enum prop', () => {
    expect(check({ variant: { $t: 'x' } }).valid).toBe(true)
  })

  it('warns about an unknown prop without failing the view', () => {
    const result = check({ variantt: 'primary' })
    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([
      {
        path: 'view.regions.main[0].props.variantt',
        message: 'Unknown prop "variantt" on Button. Did you mean "variant"?',
      },
    ])
  })

  it('skips components the grammar does not describe', () => {
    expect(check({ anything: 'x' }, 'Input')).toEqual({ valid: true, errors: [] })
  })
})

describe('mcp validateView — payload envelopes', () => {
  it('aggregates root and node shape errors without unsafe casts', () => {
    const result = validateView(
      {
        version: 2,
        view: {
          regions: {
            main: [{ component: 'Badge', props: [], bind: 'x', events: [], children: 42 }],
            other: {},
          },
        },
      },
      NAMES,
    )
    expect(result.valid).toBe(false)
    expect(result.errors.map((error) => error.path)).toEqual(
      expect.arrayContaining([
        'version',
        'view.regions.main[0].props',
        'view.regions.main[0].bind',
        'view.regions.main[0].events',
        'view.regions.main[0].children',
        'view.regions.other',
      ]),
    )
  })

  it('rejects arrays at object boundaries and bounds cyclic nodes', () => {
    expect(validateView([], NAMES).valid).toBe(false)
    expect(validateView({ view: { regions: [] } }, NAMES).valid).toBe(false)
    const node: Record<string, unknown> = { component: 'Badge' }
    node.children = [node]
    const result = validateView({ view: { regions: { main: [node] } } }, NAMES)
    expect(result.errors.at(-1)?.message).toContain('maximum depth')
  })
})
