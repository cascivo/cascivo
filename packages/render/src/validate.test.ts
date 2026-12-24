import { describe, expect, it } from 'vitest'
import { parseViewConfig, validateView, ViewConfigError } from './validate'

describe('validateView()', () => {
  it('returns valid for a well-formed config', () => {
    const result = validateView({
      view: {
        regions: {
          main: [{ component: 'Badge', props: { variant: 'secondary' } }],
        },
      },
    })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('R37: accepts the className RadioCardGroup declares', () => {
    const result = validateView({
      view: {
        regions: {
          main: [
            {
              component: 'RadioCardGroup',
              props: { name: 'plan', label: 'Plan', className: 'my-plans' },
            },
          ],
        },
      },
    })
    expect(result.errors).toEqual([])
    expect(result.valid).toBe(true)
  })

  it('flags unknown components with the path', () => {
    const result = validateView({
      view: { regions: { main: [{ component: 'NoSuchThing' }] } },
    })
    expect(result.valid).toBe(false)
    expect(result.errors[0]).toMatchObject({
      path: 'view.regions.main[0].component',
      message: expect.stringContaining('Unknown component "NoSuchThing"'),
    })
  })

  it('suggests similar names for typos', () => {
    const result = validateView({
      view: { regions: { main: [{ component: 'Budge' }] } },
    })
    expect(result.valid).toBe(false)
    const msg = result.errors[0]?.message ?? ''
    expect(msg).toMatch(/Badge/)
  })

  it('flags malformed $data refs', () => {
    const result = validateView({
      view: {
        regions: {
          main: [{ component: 'Badge', bind: { variant: 'notaref' } }],
        },
      },
    })
    expect(result.valid).toBe(false)
    expect(result.errors[0]?.message).toMatch(/\$data\./)
  })

  it('flags malformed $actions refs', () => {
    const result = validateView({
      view: {
        regions: {
          main: [{ component: 'Button', events: { onClick: 'notanaction' } }],
        },
      },
    })
    expect(result.valid).toBe(false)
    expect(result.errors[0]?.message).toMatch(/\$actions\./)
  })

  it('accepts valid $data and $actions refs', () => {
    const result = validateView({
      view: {
        regions: {
          main: [
            {
              component: 'Badge',
              bind: { variant: '$data.badge.variant' },
              events: { onClick: '$actions.handleClick' },
            },
          ],
        },
      },
    })
    // bind/events errors should be absent (prop type check skips bound props)
    const refErrors = result.errors.filter(
      (e) => e.message.includes('$data') || e.message.includes('$actions'),
    )
    expect(refErrors).toHaveLength(0)
  })

  it('flags non-object config', () => {
    const result = validateView(null)
    expect(result.valid).toBe(false)
  })

  it('accepts TranslationRef children without error', () => {
    const result = validateView({
      view: {
        regions: {
          main: [{ component: 'Badge', children: { $t: 'test.plain' } }],
        },
      },
    })
    expect(result.valid).toBe(true)
  })

  it('refuses URLs that would run script, at any depth', () => {
    const link = (href: string) => ({
      view: { regions: { main: [{ component: 'Link', props: { href }, children: 'x' }] } },
    })
    for (const href of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      ' javascript:alert(1)',
      'java\tscript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
    ]) {
      const result = validateView(link(href))
      expect(result.valid, href).toBe(false)
      expect(result.errors[0]).toMatchObject({
        path: 'view.regions.main[0].props.href',
        message: expect.stringContaining('Unsafe URL'),
      })
    }
    for (const href of [
      'https://example.com',
      'http://x',
      'mailto:a@b.c',
      'tel:+1',
      '/docs',
      '#top',
      '?q=1',
      'page',
    ]) {
      expect(validateView(link(href)).valid, href).toBe(true)
    }
    const nested = validateView({
      view: {
        regions: {
          main: [
            {
              component: 'Header',
              props: { links: [{ label: 'x', href: 'javascript:alert(1)' }] },
            },
          ],
        },
      },
    })
    expect(nested.errors.map((e) => e.path)).toContain('view.regions.main[0].props.links[0].href')
    const image = validateView({
      view: {
        regions: { main: [{ component: 'Image', props: { src: 'javascript:alert(1)', alt: '' } }] },
      },
    })
    expect(image.valid).toBe(false)
  })
})

describe('parseViewConfig()', () => {
  it('returns the original valid config', () => {
    const config = { version: 1, view: { regions: { main: [{ component: 'Badge' }] } } }
    expect(parseViewConfig(config)).toBe(config)
  })

  it('aggregates malformed root and node envelopes with exact paths', () => {
    const result = validateView({
      version: 2,
      state: [],
      view: {
        regions: {
          main: [
            {
              component: 'Badge',
              props: [],
              bind: 'variant',
              events: [],
              children: 42,
            },
          ],
          secondary: {},
        },
      },
    })
    expect(result.valid).toBe(false)
    expect(result.errors.map((error) => error.path)).toEqual(
      expect.arrayContaining([
        'version',
        'state',
        'view.regions.main[0].props',
        'view.regions.main[0].bind',
        'view.regions.main[0].events',
        'view.regions.main[0].children',
        'view.regions.secondary',
      ]),
    )
  })

  it('rejects arrays and invalid TranslationRefs instead of coercing them', () => {
    const result = validateView({
      view: {
        regions: {
          main: [
            { component: 'Badge', children: { $t: 42, params: { count: true } } },
            { component: 'Badge', props: { label: { $t: '' } } },
          ],
        },
      },
    })
    expect(result.errors.map((error) => error.path)).toEqual(
      expect.arrayContaining([
        'view.regions.main[0].children.$t',
        'view.regions.main[0].children.params.count',
        'view.regions.main[1].props.label.$t',
      ]),
    )
    expect(validateView([]).valid).toBe(false)
    expect(validateView({ view: { regions: [] } }).valid).toBe(false)
  })

  it('checks URLs and JSON values for host components too', () => {
    const result = validateView(
      {
        view: {
          regions: {
            main: [
              {
                component: 'HostLink',
                props: { href: 'javascript:alert(1)', callback: () => undefined },
              },
            ],
          },
        },
      },
      { components: ['HostLink'] },
    )
    expect(result.errors.map((error) => error.path)).toEqual(
      expect.arrayContaining([
        'view.regions.main[0].props.href',
        'view.regions.main[0].props.callback',
      ]),
    )
  })

  it('throws one error containing every validation issue', () => {
    let thrown: unknown
    try {
      parseViewConfig({ version: 2, view: { regions: { main: [{ component: '' }] } } })
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(ViewConfigError)
    expect((thrown as ViewConfigError).errors).toHaveLength(2)
    expect((thrown as Error).message).toContain('version: version must be 1')
    expect((thrown as Error).message).toContain('view.regions.main[0].component')
  })

  it('bounds cyclic and excessively deep input', () => {
    const node: Record<string, unknown> = { component: 'Card' }
    node.children = [node]
    const result = validateView({ view: { regions: { main: [node] } } })
    expect(result.valid).toBe(false)
    expect(result.errors.at(-1)?.message).toContain('maximum depth')
  })
})
