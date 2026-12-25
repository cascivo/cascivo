import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { BASIC_FUNCTIONS } from './a2ui.ts'
import { A2UI_V1_CATALOG_ID, toA2uiV1Catalog } from './a2ui-v1.ts'
import type { Catalog, CatalogComponent, JsonSchema } from './catalog-model.ts'

const C = 'https://a2ui.org/specification/v1_0/common_types.json#/$defs/'
const component = (over: Partial<CatalogComponent>): CatalogComponent => ({
  description: 'd',
  category: 'x',
  props: { type: 'object', properties: {}, additionalProperties: false },
  slots: {},
  events: {},
  omitted: {},
  ...over,
})

const catalog: Catalog = {
  $id: 'x',
  version: 1,
  components: {
    Alpha: component({
      props: {
        type: 'object',
        required: ['label'],
        additionalProperties: false,
        properties: {
          label: { type: 'string' },
          accessibility: { type: 'string' },
          '@metadata': { type: 'string' },
        },
      },
      slots: { children: { arity: 'many', required: false, text: true } },
      events: { onClick: { description: 'click' } },
    }),
  },
}

const functions = Object.fromEntries(
  BASIC_FUNCTIONS.map((name) => [
    name,
    {
      type: 'object',
      returnType: name === 'openUrl' ? 'void' : 'any',
      ...(name === 'openUrl' ? { requiresUserActivation: true } : {}),
      properties: { '@call': { const: name } },
      required: ['@call'],
    },
  ]),
) as Record<string, JsonSchema>

const out = toA2uiV1Catalog(catalog, functions)
const alpha = out['components']['Alpha'] as JsonSchema
const branch = (alpha['allOf'] as JsonSchema[])[1] as JsonSchema
const props = branch['properties'] as Record<string, JsonSchema>

describe('toA2uiV1Catalog', () => {
  it('uses v1 refs and keeps ordinary envelope-shaped prop names available', () => {
    assert.deepEqual((alpha['allOf'] as JsonSchema[])[0], { $ref: C + 'ComponentCommon' })
    assert.deepEqual(props['label'], { $ref: C + 'DynamicString' })
    assert.deepEqual(props['accessibility'], { $ref: C + 'DynamicString' })
    assert.equal(props['@metadata'], undefined)
    assert.deepEqual(alpha['x-cascivo-omitted'], {
      '@metadata': { reason: 'reserved-name' },
    })
  })

  it('maps slots and events to v1 common types', () => {
    assert.deepEqual(props['children'], {
      oneOf: [{ $ref: C + 'ChildList' }, { $ref: C + 'DynamicString' }],
      description: 'IDs of child components, a template, or text.',
    })
    assert.deepEqual(props['onClick'], { $ref: C + 'Action', description: 'click' })
  })

  it('declares the protocol and fail-closed function callers', () => {
    assert.equal(out['protocolVersion'], '1.0')
    assert.equal(out['catalogId'], A2UI_V1_CATALOG_ID)
    assert.equal(out['$id'], A2UI_V1_CATALOG_ID)
    const fn = out['functions']['openUrl'] as JsonSchema
    assert.equal(fn['allowedCallers'], 'rendererOnly')
    assert.equal(fn['requiresUserActivation'], true)
    assert.equal((out['functions'] as JsonSchema)['required']['allowedCallers'], 'rendererOnly')
  })
})
