import { describe, expect, it } from 'vitest'
import { compositionIssues, getA2uiCatalog, validateA2ui } from './a2ui'

const BASIC_V1 = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'
const CASCIVO_V1 = 'https://cascivo.com/a2ui/v1_0/catalog.json'
const BASIC_V0 = 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json'

const createV1 = (components: unknown[], catalogId: string | null = BASIC_V1) => ({
  version: '1.0',
  createSurface: {
    surfaceId: 's',
    ...(catalogId === null ? {} : { catalogId }),
    ...(components.length === 0 ? {} : { components }),
    dataModel: { name: 'Ada' },
  },
})

describe('validateA2ui v1.0', () => {
  it('accepts an official-style initial surface with data and components', () => {
    expect(
      validateA2ui(
        createV1([
          { id: 'root', component: 'Column', children: ['field'] },
          {
            id: 'field',
            component: 'TextField',
            label: 'Name',
            value: { '@path': '/name' },
            placeholder: 'Your name',
            '@checks': [
              {
                condition: { '@call': 'required', args: { value: { '@path': '/name' } } },
                message: 'Name is required.',
              },
            ],
          },
        ]),
      ),
    ).toEqual({ valid: true, errors: [] })
  })

  it('accepts cascivo and mixed catalogs, including an explicit catalog without a default', () => {
    expect(
      validateA2ui(createV1([{ id: 'root', component: 'Text', children: 'Hello' }], CASCIVO_V1)),
    ).toMatchObject({ valid: true })
    expect(
      validateA2ui(
        createV1([
          { id: 'root', component: 'Column', children: ['text'] },
          { id: 'text', component: 'Text', '@catalogId': CASCIVO_V1, children: 'Hello' },
        ]),
      ),
    ).toMatchObject({ valid: true })
    expect(
      validateA2ui(
        createV1([{ id: 'root', component: 'Text', '@catalogId': BASIC_V1, text: 'Hello' }], null),
      ),
    ).toMatchObject({ valid: true })
    expect(
      validateA2ui(createV1([{ id: 'root', component: 'Text', text: 'Hello' }], null)),
    ).toMatchObject({ valid: false })
  })

  it('rejects invalid identifiers, legacy bindings, and missing function args with exact paths', () => {
    const invalidId = validateA2ui(
      createV1([{ id: 'user-card', component: 'Text', text: 'Hello' }]),
    )
    expect(invalidId).toMatchObject({ valid: false })
    expect(invalidId.errors.some((error) => error.path.includes('/id'))).toBe(true)
    expect(
      validateA2ui(createV1([{ id: 'root', component: 'Text', text: { path: '/name' } }])),
    ).toMatchObject({ valid: false })
    const missingArg = validateA2ui(
      createV1([{ id: 'root', component: 'Text', text: { '@call': 'formatString', args: {} } }]),
    )
    expect(missingArg).toMatchObject({ valid: false })
    expect(missingArg.errors.some((error) => error.path.includes('/args/value'))).toBe(true)
  })

  it('allows schema-free UI fallback but rejects rendererOnly agent RPC', () => {
    expect(
      validateA2ui(
        createV1([
          {
            id: 'root',
            component: 'Text',
            text: { '@call': 'remoteText', args: { value: { '@path': '/name' } } },
          },
        ]),
      ),
    ).toMatchObject({ valid: true })
    const rpc = validateA2ui({
      version: '1.0',
      callRendererFunction: {
        functionCallId: 'call',
        callFunction: {
          '@call': 'required',
          catalogId: BASIC_V1,
          args: { value: 'x' },
        },
      },
    })
    expect(rpc).toMatchObject({ valid: false })
    expect(rpc.errors).toContainEqual(expect.objectContaining({ code: 'INVALID_FUNCTION_CALL' }))
  })

  it('validates sequences statefully and requires explicit null for deletion', () => {
    const valid = validateA2ui([
      createV1([]),
      { version: '1.0', updateDataModel: { surfaceId: 's', path: '/name', value: null } },
      { version: '1.0', deleteSurface: { surfaceId: 'missing' } },
    ])
    expect(valid).toMatchObject({ valid: true })
    const invalid = validateA2ui([
      createV1([]),
      { version: '1.0', updateDataModel: { surfaceId: 's', path: '/name' } },
    ])
    expect(invalid).toMatchObject({ valid: false })
    expect(invalid.errors[0]?.path).toContain('/1/updateDataModel')
    expect(validateA2ui([createV1([]), createV1([])])).toMatchObject({
      valid: false,
      errors: [expect.objectContaining({ code: 'INTEGRITY_ERROR' })],
    })
  })

  it('rejects non-object root replacement and oversized input', () => {
    expect(
      validateA2ui([
        createV1([]),
        { version: '1.0', updateDataModel: { surfaceId: 's', path: '/', value: 4 } },
      ]),
    ).toMatchObject({ valid: false })
    expect(
      validateA2ui({ version: '1.0', createSurface: { surfaceId: 'x'.repeat(1_000_001) } }),
    ).toMatchObject({
      valid: false,
      errors: [expect.objectContaining({ code: 'LIMIT_EXCEEDED' })],
    })
  })
})

describe('validateA2ui v0.9 compatibility', () => {
  it('accepts official v0.9 messages and bindings', () => {
    expect(
      validateA2ui(
        {
          version: 'v0.9',
          createSurface: { surfaceId: 's', catalogId: BASIC_V0 },
        },
        '0.9',
      ),
    ).toMatchObject({ valid: true })
    expect(
      validateA2ui(
        [
          { version: 'v0.9', createSurface: { surfaceId: 's', catalogId: BASIC_V0 } },
          {
            version: 'v0.9',
            updateComponents: {
              surfaceId: 's',
              components: [{ id: 'root', component: 'Text', text: { path: '/name' } }],
            },
          },
        ],
        '0.9',
      ),
    ).toMatchObject({ valid: true })
  })

  it('rejects unknown v0.9 functions and unknown deletion', () => {
    expect(
      validateA2ui(
        [
          { version: 'v0.9', createSurface: { surfaceId: 's', catalogId: BASIC_V0 } },
          {
            version: 'v0.9',
            updateComponents: {
              surfaceId: 's',
              components: [{ id: 'root', component: 'Text', text: { call: 'missing' } }],
            },
          },
        ],
        '0.9',
      ),
    ).toMatchObject({ valid: false })
    expect(
      validateA2ui(
        {
          version: 'v0.9',
          deleteSurface: { surfaceId: 'missing' },
        },
        '0.9',
      ),
    ).toMatchObject({ valid: false })
  })
})

describe('getA2uiCatalog', () => {
  it('returns versioned catalogs and isolates callers from the cached schema', () => {
    const first = getA2uiCatalog('1.0', 'cascivo')
    expect(first).toMatchObject({
      version: '1.0',
      catalogId: CASCIVO_V1,
      mimeType: 'application/a2ui+json',
      catalog: { protocolVersion: '1.0' },
    })
    first.catalog['title'] = 'changed'
    expect(getA2uiCatalog('1.0', 'cascivo').catalog['title']).not.toBe('changed')
    expect(getA2uiCatalog('0.9', 'basic')).toMatchObject({
      catalogId: BASIC_V0,
      mimeType: 'application/json+a2ui',
    })
  })
})

describe('validateA2ui formatString templates', () => {
  it('checks nested calls without executing the template', () => {
    const template = (value: string) =>
      createV1([
        {
          id: 'root',
          component: 'Text',
          text: { '@call': 'formatString', args: { value } },
        },
      ])
    expect(validateA2ui(template('${remoteText()}'))).toMatchObject({ valid: true })
    const activation = validateA2ui(template('${openUrl(url:"https://example.com")}'))
    expect(activation).toMatchObject({ valid: false })
    expect(activation.errors.some((error) => error.path.endsWith('/args/value'))).toBe(true)
    expect(validateA2ui(template('${@unknown()}'))).toMatchObject({ valid: false })
  })
})

describe('validateA2ui composition constraints', () => {
  it('derives child edges from catalog schemas and checks both directions', () => {
    const schema = getA2uiCatalog('1.0', 'basic').catalog
    const definitions = schema['components'] as Record<string, Record<string, unknown>>
    definitions['Column']!['allowedChildren'] = ['Text']
    definitions['Text']!['allowedParents'] = ['Row']
    const catalog = { id: BASIC_V1, schema, components: new Map(), functions: new Map() }
    const tree = new Map([
      [
        'root',
        {
          value: { id: 'root', component: 'Column', children: ['text'] },
          catalog,
          path: '/createSurface/components/0',
        },
      ],
      [
        'text',
        {
          value: { id: 'text', component: 'Text', text: 'hello' },
          catalog,
          path: '/createSurface/components/1',
        },
      ],
    ])
    const errors = compositionIssues({ common: {} } as never, tree, new Set(['root', 'text']))
    expect(errors).toEqual([
      expect.objectContaining({ code: 'UNALLOWED_PARENT', path: '/createSurface/components/1' }),
    ])
    definitions['Text']!['allowedParents'] = ['Column']
    expect(compositionIssues({ common: {} } as never, tree, new Set(['root', 'text']))).toEqual([])
    definitions['Column']!['allowedChildren'] = ['Row']
    expect(compositionIssues({ common: {} } as never, tree, new Set(['root']))).toEqual([
      expect.objectContaining({
        code: 'UNALLOWED_CHILD',
        path: '/createSurface/components/0/children/0',
      }),
    ])
  })
})
