/** Projects the protocol-neutral component catalog onto an A2UI v1.0 custom catalog. */
import { BASIC_FUNCTIONS } from './a2ui.ts'
import type { Catalog, CatalogComponent, JsonSchema } from './catalog-model.ts'

const COMMON = 'https://a2ui.org/specification/v1_0/common_types.json#/$defs/'

export const A2UI_V1_CATALOG_ID = 'https://cascivo.com/a2ui/v1_0/catalog.json'
export const A2UI_V1_RESERVED = new Set(['id', 'component'])

const ref = (name: string): JsonSchema => ({ $ref: COMMON + name })

function withMeta(base: JsonSchema, source: JsonSchema): JsonSchema {
  const out = { ...base }
  if (typeof source['description'] === 'string') out['description'] = source['description']
  if ('default' in source) out['default'] = source['default']
  return out
}

function dataSchema(schema: JsonSchema): JsonSchema {
  if (Array.isArray(schema['enum'])) return schema
  const items = schema['items']
  const itemType =
    typeof items === 'object' && items !== null && 'type' in items ? items['type'] : undefined
  switch (schema['type']) {
    case 'string':
      return withMeta(ref('DynamicString'), schema)
    case 'number':
      return withMeta(ref('DynamicNumber'), schema)
    case 'boolean':
      return withMeta(ref('DynamicBoolean'), schema)
    case 'array':
      if (
        itemType === 'string' &&
        Object.keys(schema).every((k) => ['type', 'items', 'description', 'default'].includes(k))
      )
        return withMeta(ref('DynamicStringList'), schema)
      break
  }
  return { anyOf: [schema, ref('DataBinding')] }
}

function toComponent(name: string, c: CatalogComponent): JsonSchema {
  const props: Record<string, JsonSchema> = { component: { const: name } }
  const omitted: Record<string, { reason: string }> = {}
  const required = new Set<string>()
  const put = (key: string, schema: JsonSchema, isRequired: boolean): void => {
    if (A2UI_V1_RESERVED.has(key) || /^@([^@]|$)/.test(key)) {
      omitted[key] = { reason: 'reserved-name' }
      return
    }
    props[key] = schema
    if (isRequired) required.add(key)
  }
  for (const [k, s] of Object.entries(c.props.properties)) {
    put(k, dataSchema(s), c.props.required?.includes(k) ?? false)
  }
  for (const [k, s] of Object.entries(c.slots)) {
    const [base, lead]: [JsonSchema, string] = s.text
      ? [
          { oneOf: [ref('ChildList'), ref('DynamicString')] },
          'IDs of child components, a template, or text.',
        ]
      : s.arity === 'many'
        ? [ref('ChildList'), 'IDs of child components, or a template.']
        : [ref('ComponentId'), 'ID of a child component.']
    const description = s.description ? `${lead} ${s.description}` : lead
    put(k, { ...base, description }, s.required)
  }
  for (const [k, e] of Object.entries(c.events)) {
    put(k, e.description ? { ...ref('Action'), description: e.description } : ref('Action'), false)
  }
  const out: JsonSchema = {
    type: 'object',
    allOf: [
      ref('ComponentCommon'),
      {
        type: 'object',
        description: c.description,
        properties: props,
        required: ['component', ...[...required].sort()],
      },
    ],
    unevaluatedProperties: false,
  }
  if (Object.keys(omitted).length > 0) out['x-cascivo-omitted'] = omitted
  return out
}

export function toA2uiV1Catalog(
  catalog: Catalog,
  basicFunctions: Readonly<Record<string, JsonSchema>>,
): JsonSchema {
  const names = Object.keys(catalog.components).sort()
  const components: Record<string, JsonSchema> = {}
  for (const name of names) {
    const component = catalog.components[name]
    if (component) components[name] = toComponent(name, component)
  }
  const functions: Record<string, JsonSchema> = {}
  for (const name of BASIC_FUNCTIONS) {
    const definition = basicFunctions[name]
    if (!definition) throw new Error(`A2UI v1.0 basic catalog is missing function ${name}`)
    functions[name] = { allowedCallers: 'rendererOnly', ...definition }
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: A2UI_V1_CATALOG_ID,
    protocolVersion: '1.0',
    catalogId: A2UI_V1_CATALOG_ID,
    title: 'cascivo A2UI catalog',
    description:
      'cascivo components as an A2UI v1.0 custom catalog, derived from the protocol-neutral component catalog.',
    instructions:
      'Use only the declared components, props, slots and events. Resolve dynamic values with @path or @call; never emit executable code.',
    components,
    functions,
    $defs: {
      anyComponent: { oneOf: names.map((name) => ({ $ref: `#/components/${name}` })) },
      anyFunction: {
        oneOf: BASIC_FUNCTIONS.map((name) => ({ $ref: `#/functions/${name}` })),
      },
    },
  }
}
