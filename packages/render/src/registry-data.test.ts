import { describe, expect, it } from 'vitest'
import { parseRegistry } from './registry-data'

const valid = {
  version: '1.0.0',
  components: [
    {
      name: 'badge',
      meta: {
        name: 'Badge',
        description: 'Status label',
        category: 'display',
        props: [{ name: 'variant', type: 'string', required: false }],
      },
      futureField: true,
    },
  ],
}

describe('parseRegistry', () => {
  it('accepts a valid legacy registry and preserves forward-compatible fields', () => {
    expect(parseRegistry(valid)).toBe(valid)
  })

  it.each([
    null,
    [],
    { version: 1, components: [] },
    { version: '1', components: {} },
    { version: '1', components: [null] },
    { version: '1', components: [{ name: 'badge', meta: {} }] },
    {
      version: '1',
      components: [
        { name: 'badge', meta: { ...valid.components[0]!.meta, props: [{ name: 42 }] } },
      ],
    },
  ])('rejects malformed input %#', (raw) => {
    expect(() => parseRegistry(raw)).toThrow(/Invalid registry/)
  })
})
