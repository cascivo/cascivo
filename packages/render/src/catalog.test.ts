import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020'
import { describe, expect, it } from 'vitest'
import { a2uiComponents } from './a2ui-catalog-data.ts'
import { componentNames } from './component-names.ts'
import { TS_TYPE_NAME, enums } from './test-utils/enum-walk.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
const CATALOG_PATH = join(HERE, '..', 'schema', 'catalog.v1.json')
const REGISTRY_PATH = join(HERE, '..', '..', '..', 'registry.json')

interface Comp {
  parent?: string
  props: {
    properties: Record<string, { enum?: unknown[]; items?: { required?: string[] } }>
    required?: string[]
  }
  slots: Record<string, { arity: string; text?: boolean }>
  events: Record<string, unknown>
  omitted: Record<string, unknown>
}
const catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf-8')) as {
  $id: string
  version: number
  components: Record<string, Comp>
}
const registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf-8')) as {
  components: { type?: string; meta: { name: string; props?: { name: string }[] } }[]
}

describe('catalog.v1.json', () => {
  it('has the neutral $id and version 1', () => {
    expect(catalog.$id).toBe(
      'https://raw.githubusercontent.com/cascivo/cascivo/main/packages/render/schema/catalog.v1.json',
    )
    expect(catalog.version).toBe(1)
  })

  it('covers exactly the renderable names', () => {
    expect(Object.keys(catalog.components).sort()).toEqual([...componentNames].sort())
  })

  it('classifies Button and DataTable props', () => {
    const button = catalog.components['Button']!
    expect(button.slots['children']?.arity).toBe('many')
    expect(catalog.components['Input']!.slots['children']).toBeUndefined()
    expect('onClick' in button.events).toBe(true)
    expect(button.props.properties['variant']?.enum).toContain('primary')
    expect(catalog.components['DataTable']!.props.properties['columns']?.items?.required).toEqual([
      'key',
      'header',
    ])
  })

  it('declares children on layout containers that pass them through a props spread (R14)', () => {
    for (const name of ['Flex', 'Center', 'AutoGrid']) {
      const children = catalog.components[name]!.slots['children']
      expect(children, name).toMatchObject({ arity: 'many', text: true })
    }
  })

  it('has no implicit marker anywhere', () => {
    expect(JSON.stringify(catalog)).not.toContain('implicit')
  })

  it('declares value and change handlers on input components', () => {
    const props = (n: string) => catalog.components[n]!.props.properties
    for (const n of ['Input', 'Textarea', 'Select']) {
      expect((props(n)['value'] as { type?: string }).type, n).toBe('string')
      expect((props(n)['defaultValue'] as { type?: string }).type, n).toBe('string')
      expect('onChange' in catalog.components[n]!.events, n).toBe(true)
    }
    expect('onChange' in catalog.components['Slider']!.events).toBe(true)
    expect('onValueChange' in catalog.components['RadioCardGroup']!.events).toBe(true)
    expect(catalog.components['RadioCardGroup']!.props.required).toEqual(
      expect.arrayContaining(['name', 'label']),
    )
  })

  it('does not infer children from sibling components in the same file', () => {
    expect(catalog.components['Toast']!.slots['children']).toBeUndefined()
    expect(catalog.components['Radio']!.slots['children']).toBeUndefined()
    expect(catalog.components['Button']!.slots['children']?.arity).toBe('many')
  })

  it('never emits the string "undefined" as a default', () => {
    const defaults = (n: unknown, out: unknown[] = []): unknown[] => {
      if (Array.isArray(n)) n.forEach((x) => defaults(x, out))
      else if (typeof n === 'object' && n !== null) {
        for (const [k, v] of Object.entries(n)) {
          if (k === 'default') out.push(v)
          defaults(v, out)
        }
      }
      return out
    }
    expect(defaults(catalog)).not.toContain('undefined')
  })

  it('records sub-component parents', () => {
    expect(catalog.components['CardHeader']?.parent).toBe('Card')
  })

  it('never leaks TS type names into an enum', () => {
    for (const e of enums(catalog)) {
      for (const m of e) expect(typeof m === 'string' && TS_TYPE_NAME.test(m)).toBe(false)
    }
  })

  it('places every manifest prop in exactly one bucket', () => {
    const rank: Record<string, number> = { component: 0, block: 1, chart: 2, section: 3, layout: 4 }
    const canon = new Map<string, (typeof registry.components)[number]>()
    for (const e of registry.components) {
      const cur = canon.get(e.meta.name)
      if (!cur || (rank[e.type ?? ''] ?? 9) < (rank[cur.type ?? ''] ?? 9)) canon.set(e.meta.name, e)
    }
    for (const name of componentNames) {
      const entry = canon.get(name)
      if (!entry) continue
      const c = catalog.components[name]!
      for (const p of entry.meta.props ?? []) {
        const hits = [c.props.properties, c.slots, c.events, c.omitted].filter((b) => p.name in b)
        expect(hits.length, `${name}.${p.name}`).toBe(1)
      }
    }
  })
})

describe('A2UI v0.9 catalog', () => {
  const A2UI_PATH = join(HERE, '..', 'schema', 'a2ui', 'v0_9', 'catalog.json')
  const SITE_PATH = join(
    HERE,
    '..',
    '..',
    '..',
    'apps',
    'site',
    'public',
    'a2ui',
    'v0_9',
    'catalog.json',
  )
  const ID = 'https://cascivo.com/a2ui/v0_9/catalog.json'
  const a2ui = JSON.parse(readFileSync(A2UI_PATH, 'utf-8')) as Record<string, unknown> & {
    components: Record<string, { allOf: { properties?: Record<string, unknown> }[] }>
  }
  const common: unknown = JSON.parse(
    readFileSync(join(HERE, '__fixtures__', 'a2ui', 'v0_9', 'common_types.json'), 'utf-8'),
  )
  const ajv = new Ajv2020({ strict: false })
  ajv.addSchema(common as object)
  // common_types' relative `catalog.json#/$defs/anyFunction` resolves against
  // https://a2ui.org/.../catalog.json, not our $id, so our own anyFunction is never reached; stub it.
  ajv.addSchema({
    $id: 'https://a2ui.org/specification/v0_9/catalog.json',
    $defs: { anyFunction: { type: 'object' } },
  })
  const validator = (name: string) => ajv.compile({ $ref: `${ID}#/components/${name}` })
  ajv.addSchema(a2ui as object)

  it('packaged and site copies are byte-identical with the expected ids', () => {
    expect(readFileSync(SITE_PATH, 'utf-8')).toBe(readFileSync(A2UI_PATH, 'utf-8'))
    expect(a2ui['catalogId']).toBe(ID)
    expect(a2ui['$id']).toBe(ID)
  })

  it('defines anyFunction over exactly the functions keys', () => {
    const fns = Object.keys(a2ui['functions'] as object)
    const defs = a2ui['$defs'] as { anyFunction: { oneOf: { $ref: string }[] } }
    expect(fns).toHaveLength(14)
    expect(defs.anyFunction.oneOf.map((r) => r.$ref)).toEqual(fns.map((f) => `#/functions/${f}`))
  })

  it('omits reserved-name props, recording them', () => {
    const search = a2ui.components['Search'] as unknown as {
      allOf: { properties?: Record<string, unknown> }[]
      'x-cascivo-omitted': Record<string, { reason: string }>
    }
    expect(search.allOf[1]?.properties?.['id']).toBeUndefined()
    expect(search['x-cascivo-omitted']['id']?.reason).toBe('reserved-name')
  })

  it('validates Button', () => {
    const v = validator('Button')
    const ok = { id: 'b', component: 'Button', children: ['t'], onClick: { event: { name: 'go' } } }
    expect(v(ok)).toBe(true)
    expect(v({ ...ok, foo: 1 })).toBe(false)
  })

  it('accepts text, a binding or child ids for children (R13)', () => {
    const text = validator('Text')
    expect(text({ id: 't', component: 'Text', children: 'Hello' })).toBe(true)
    expect(text({ id: 't', component: 'Text', children: { path: '/greeting' } })).toBe(true)
    expect(text({ id: 't', component: 'Text', children: ['t1'] })).toBe(true)
    expect(validator('Button')({ id: 'b', component: 'Button', children: 'Save' })).toBe(true)
    expect(text({ id: 't', component: 'Text', children: 1 })).toBe(false)
  })

  it('validates Input data bindings', () => {
    const v = validator('Input')
    expect(v({ id: 'i', component: 'Input', label: { path: '/form/label' } })).toBe(true)
  })

  it('validates DataTable columns', () => {
    const v = validator('DataTable')
    const base = { id: 'd', component: 'DataTable', rows: { path: '/rows' } }
    expect(v({ ...base, columns: [{ key: 'a', header: 'A' }] })).toBe(true)
    expect(v({ ...base, columns: { path: '/cols' } })).toBe(true)
    expect(v({ ...base, columns: [{ header: 'A' }] })).toBe(false)
  })
})

describe('A2UI v1.0 catalog', () => {
  const A2UI_PATH = join(HERE, '..', 'schema', 'a2ui', 'v1_0', 'catalog.json')
  const SITE_PATH = join(
    HERE,
    '..',
    '..',
    '..',
    'apps',
    'site',
    'public',
    'a2ui',
    'v1_0',
    'catalog.json',
  )
  const FIXTURES = join(HERE, '__fixtures__', 'a2ui', 'v1_0')
  const ID = 'https://cascivo.com/a2ui/v1_0/catalog.json'
  const a2ui = JSON.parse(readFileSync(A2UI_PATH, 'utf-8')) as Record<string, unknown>
  const common = JSON.parse(readFileSync(join(FIXTURES, 'common_types.json'), 'utf-8')) as Record<
    string,
    unknown
  >
  const definition = JSON.parse(
    readFileSync(join(FIXTURES, 'catalog_definition.json'), 'utf-8'),
  ) as object
  const ajv = new Ajv2020({ strict: false })
  ajv.addSchema(common as object)
  ajv.addSchema({ ...common, $id: 'https://cascivo.com/a2ui/v1_0/common_types.json' } as object)
  ajv.addSchema({
    $id: 'https://a2ui.org/specification/v1_0/catalog.json',
    $defs: { anyFunction: { type: 'object' } },
  })
  ajv.addSchema(a2ui as object)

  it('packaged and site copies are byte-identical and valid against the official definition', () => {
    expect(readFileSync(SITE_PATH, 'utf-8')).toBe(readFileSync(A2UI_PATH, 'utf-8'))
    expect(a2ui['protocolVersion']).toBe('1.0')
    expect(a2ui['catalogId']).toBe(ID)
    const validate = ajv.compile(definition)
    expect(validate(a2ui)).toBe(true)
    expect(validate.errors).toBeNull()
  })

  it('validates v1 envelope keys, identifiers and dynamic bindings', () => {
    const button = ajv.compile({ $ref: `${ID}#/components/Button` })
    const ok = {
      id: 'user_card',
      component: 'Button',
      children: ['label'],
      onClick: { event: { name: 'save', userMessage: 'Save the user' } },
      '@accessibility': { label: 'Save user', live: 'polite', hidden: false },
    }
    expect(button(ok)).toBe(true)
    expect(button({ ...ok, id: 'user-card' })).toBe(false)
    expect(button({ ...ok, extra: true })).toBe(false)
    const input = ajv.compile({ $ref: `${ID}#/components/Input` })
    expect(input({ id: 'name', component: 'Input', label: { '@path': '/form/label' } })).toBe(true)
    expect(input({ id: 'name', component: 'Input', label: { path: '/form/label' } })).toBe(false)
  })
})

describe('package exports', () => {
  const pkg = JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf-8')) as {
    exports: Record<string, string>
  }
  it.each([
    './schema/catalog.v1.json',
    './schema/a2ui/v0_9/catalog.json',
    './schema/a2ui/v1_0/catalog.json',
  ])('exports %s and the file exists', (key) => {
    const target = pkg.exports[key]
    expect(target).toBe(key)
    expect(() => readFileSync(join(HERE, '..', target ?? ''), 'utf-8')).not.toThrow()
  })
  it.each(['v0_9', 'v1_0'])('exports ./a2ui/%s from the built entry', (version) => {
    const entry = pkg.exports[`./a2ui/${version}`] as unknown as Record<string, string>
    expect(entry).toEqual({
      types: `./dist/a2ui-${version}.d.ts`,
      import: `./dist/a2ui-${version}.js`,
      default: `./dist/a2ui-${version}.js`,
    })
  })
})

describe('a2uiComponents', () => {
  it('carries slots and events for renderable components', () => {
    expect(a2uiComponents['Button']!.slots['children']).toEqual({ arity: 'many', text: true })
    expect(a2uiComponents['Button']!.events).toContain('onClick')
    expect(Object.keys(a2uiComponents).sort()).toEqual(Object.keys(a2uiComponents))
    expect(Object.keys(a2uiComponents)).toEqual(Object.keys(catalog.components).sort())
  })
})
