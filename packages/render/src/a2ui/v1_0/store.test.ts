import { describe, expect, it, vi } from 'vitest'
import { isBinding, isFunctionCall } from '../catalog-spec'
import type { A2uiCatalogSpec, A2uiFunctionSpec } from '../catalog-spec'
import { resolveDynamic } from '../functions'
import type { ResolveContext } from '../functions'
import { A2UI_LITERAL } from '../messages'
import { officialRendererErrors } from '../../test-utils/a2ui-v1-renderer-schema'
import { getA2uiV1InnerStore, createA2uiV1Store } from './store'
import type { A2uiV1Store } from './store'
import {
  A2UI_V1_BASIC_CATALOG_ID,
  A2UI_V1_CATALOG_ID,
  basicV1Functions,
  basicV1CatalogSpec,
  cascivoV1CatalogSpec,
} from './spec'

const CUSTOM = 'urn:test:catalog'

function customSpec(functions: Readonly<Record<string, A2uiFunctionSpec>> = {}): A2uiCatalogSpec {
  return {
    id: CUSTOM,
    protocolVersion: '1.0',
    functions,
    childProps: { Custom: { child: 'one', children: 'many' } },
    actionProps: { Custom: ['action'] },
    has: (name) => name === 'Custom',
    validate: (component) =>
      component.component === 'Custom'
        ? []
        : [{ prop: '', message: `Unknown component ${component.component}.` }],
  }
}

function makeStore(spec = customSpec(), limits = {}) {
  return createA2uiV1Store({
    catalogs: [basicV1CatalogSpec, cascivoV1CatalogSpec, spec],
    limits: { remoteTimeoutMs: 1000, ...limits },
  })
}

function create(store: A2uiV1Store, surfaceId = 's', extra: Record<string, unknown> = {}) {
  return store.apply({
    version: '1.0',
    createSurface: { surfaceId, catalogId: A2UI_V1_BASIC_CATALOG_ID, ...extra },
  })
}

function customComponent(extra: Record<string, unknown> = {}) {
  return { id: 'root', component: 'Custom', '@catalogId': CUSTOM, ...extra }
}

async function flush() {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('A2UI v1.0 store messages', () => {
  it('creates a surface with initial data and mixed-catalog components', () => {
    const store = makeStore()
    const errors = create(store, 's', {
      dataModel: { name: 'Ada' },
      components: [
        { id: 'root', component: 'Column', children: ['text', 'custom'] },
        { id: 'text', component: 'Text', text: { '@path': '/name' } },
        customComponent({ id: 'custom', value: { '@path': '/name' } }),
      ],
    })
    expect(errors).toEqual([])
    expect(store.surfaceIds.value).toEqual(['s'])
    expect(store.dataModel('s')).toEqual({ name: 'Ada' })
    const inner = getA2uiV1InnerStore(store)
    expect(inner.surface('s')?.component('text').value?.catalogId).toBe(A2UI_V1_BASIC_CATALOG_ID)
    expect(inner.surface('s')?.component('custom').value?.catalogId).toBe(CUSTOM)
    expect(store.capabilities()).toEqual({
      '1.0': {
        supportedCatalogIds: [A2UI_V1_BASIC_CATALOG_ID, A2UI_V1_CATALOG_ID, CUSTOM],
      },
    })
  })

  it('does not use an advertised catalog as an implicit default', () => {
    const store = makeStore()
    expect(
      store.apply({
        version: '1.0',
        createSurface: {
          surfaceId: 's',
          components: [{ id: 'root', component: 'Text', text: 'hello' }],
        },
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED' } }])
    expect(
      store.apply({
        version: '1.0',
        createSurface: {
          surfaceId: 'explicit',
          components: [
            {
              id: 'root',
              component: 'Text',
              '@catalogId': A2UI_V1_BASIC_CATALOG_ID,
              text: 'hello',
            },
          ],
        },
      }),
    ).toEqual([])
  })

  it('enforces UAX #31 component and child identifiers', () => {
    const store = makeStore()
    create(store)
    expect(
      store.apply({
        version: '1.0',
        updateComponents: {
          surfaceId: 's',
          components: [{ id: 'user-card', component: 'Text', text: 'bad' }],
        },
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED', path: '/components/0/id' } }])
    expect(
      store.apply({
        version: '1.0',
        updateComponents: {
          surfaceId: 's',
          components: [customComponent({ child: 'not-valid' })],
        },
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED', path: '/components/0/child' } }])
    expect(
      store.apply({
        version: '1.0',
        updateComponents: {
          surfaceId: 's',
          components: [customComponent({ id: 'user_card', child: 'child_1' })],
        },
      }),
    ).toEqual([])
  })

  it('keeps literal path and call dictionaries literal and supports escaped at-keys', () => {
    const store = makeStore()
    expect(
      store.apply({
        version: '1.0',
        createSurface: {
          surfaceId: 's',
          components: [
            customComponent({
              config: { path: '/secret', call: 'literal', '@@path': 'escaped' },
            }),
          ],
        },
      }),
    ).toEqual([])
    const component = getA2uiV1InnerStore(store).surface('s')?.component('root').value
    const config = component?.props['config']
    expect(config).toMatchObject({ path: '/secret', call: 'literal', '@path': 'escaped' })
    expect(Reflect.get(config!, A2UI_LITERAL)).toBe(true)
    expect(isBinding(config)).toBe(false)
    expect(isFunctionCall(config)).toBe(false)
  })

  it('rejects unknown reserved keys', () => {
    const store = makeStore()
    expect(
      store.apply({
        version: '1.0',
        createSurface: {
          surfaceId: 's',
          components: [customComponent({ value: { '@unknown': true } })],
        },
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED' } }])
  })

  it('requires value for updates and deletes only on explicit null', () => {
    const store = makeStore()
    create(store, 's', { dataModel: { a: 1, b: 2 } })
    expect(
      store.apply({
        version: '1.0',
        updateDataModel: { surfaceId: 's', path: '/a' },
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED', path: '/updateDataModel/value' } }])
    expect(store.dataModel('s')).toEqual({ a: 1, b: 2 })
    expect(
      store.apply({
        version: '1.0',
        updateDataModel: { surfaceId: 's', path: '/a', value: null },
      }),
    ).toEqual([])
    expect(store.dataModel('s')).toEqual({ b: 2 })
  })

  it('maps duplicate creation to INTEGRITY_ERROR and unknown deletion to a no-op', () => {
    const store = makeStore()
    create(store)
    expect(create(store)).toMatchObject([{ error: { code: 'INTEGRITY_ERROR' } }])
    expect(
      store.apply({
        version: '1.0',
        deleteSurface: { surfaceId: 'missing' },
      }),
    ).toEqual([])
    expect(store.apply({ version: '1.0', deleteSurface: { surfaceId: 's' } })).toEqual([])
    expect(store.apply({ version: '1.0', deleteSurface: { surfaceId: 's' } })).toEqual([])
    expect(create(store)).toEqual([])
  })

  it('validates the v1 basic component differences', () => {
    const store = makeStore()
    create(store)
    const update = (component: Record<string, unknown>) =>
      store.apply({
        version: '1.0',
        updateComponents: { surfaceId: 's', components: [component] },
      })
    expect(update({ id: 'root', component: 'TextField', label: 'Name' })).toMatchObject([
      { error: { code: 'VALIDATION_FAILED', path: '/components/0/value' } },
    ])
    expect(
      update({
        id: 'root',
        component: 'TextField',
        label: 'Name',
        value: { '@path': '/name' },
        placeholder: 'Your name',
      }),
    ).toEqual([])
    expect(
      update({
        id: 'root',
        component: 'Slider',
        max: 10,
        value: 2,
        steps: 0,
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED', path: '/components/0/steps' } }])
    expect(
      update({
        id: 'root',
        component: 'Text',
        text: '# Title',
        variant: 'h1',
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED', path: '/components/0/variant' } }])
  })
})

describe('A2UI v1.0 function boundaries and RPC', () => {
  it('rejects agentOnly UI bindings statically without executing them', () => {
    const handler = vi.fn(() => 'secret')
    const store = makeStore(
      customSpec({
        agentFn: { allowedCallers: 'agentOnly', returnType: 'string', handler },
      }),
    )
    expect(
      store.apply({
        version: '1.0',
        createSurface: {
          surfaceId: 's',
          components: [
            customComponent({
              value: { '@call': 'agentFn', catalogId: CUSTOM },
            }),
          ],
        },
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED' } }])
    expect(handler).not.toHaveBeenCalled()
  })

  it('executes authorized agent calls against only the requested surface model', async () => {
    const handler = vi.fn((args: Readonly<Record<string, unknown>>) => args['value'] ?? 'empty')
    const store = makeStore(
      customSpec({
        readValue: { allowedCallers: 'rendererOrAgent', returnType: 'any', handler },
      }),
    )
    create(store, 's', { dataModel: { name: 'Ada' } })
    create(store, 'other', { dataModel: { name: 'Wrong' } })
    expect(
      store.apply({
        version: '1.0',
        callRendererFunction: {
          surfaceId: 's',
          functionCallId: 'call-1',
          callFunction: {
            '@call': 'readValue',
            catalogId: CUSTOM,
            args: { value: { '@path': '/name' } },
          },
        },
      }),
    ).toEqual([])
    expect(
      store.apply({
        version: '1.0',
        callRendererFunction: {
          functionCallId: 'call-2',
          callFunction: {
            '@call': 'readValue',
            catalogId: CUSTOM,
            args: { value: { '@path': '/name' } },
          },
        },
      }),
    ).toEqual([])
    await flush()
    expect(store.drainMessages()).toEqual([
      {
        version: '1.0',
        rendererFunctionResponse: { functionCallId: 'call-1', value: 'Ada' },
      },
      {
        version: '1.0',
        rendererFunctionResponse: { functionCallId: 'call-2', value: 'empty' },
      },
    ])
  })

  it('rejects rendererOnly and nested rendererOnly calls before execution', async () => {
    const local = vi.fn(() => 'local')
    const outer = vi.fn(() => 'outer')
    const store = makeStore(
      customSpec({
        local: { allowedCallers: 'rendererOnly', returnType: 'string', handler: local },
        outer: { allowedCallers: 'agentOnly', returnType: 'string', handler: outer },
      }),
    )
    create(store)
    store.apply({
      version: '1.0',
      callRendererFunction: {
        functionCallId: 'direct',
        callFunction: { '@call': 'local', catalogId: CUSTOM },
      },
    })
    store.apply({
      version: '1.0',
      callRendererFunction: {
        functionCallId: 'nested',
        callFunction: {
          '@call': 'outer',
          catalogId: CUSTOM,
          args: { value: { '@call': 'local', catalogId: CUSTOM } },
        },
      },
    })
    await flush()
    expect(store.drainMessages()).toMatchObject([
      {
        rendererFunctionResponse: {
          functionCallId: 'direct',
          error: { code: 'INVALID_FUNCTION_CALL' },
        },
      },
      {
        rendererFunctionResponse: {
          functionCallId: 'nested',
          error: { code: 'INVALID_FUNCTION_CALL' },
        },
      },
    ])
    expect(local).not.toHaveBeenCalled()
    expect(outer).not.toHaveBeenCalled()
  })

  it('returns exactly one response for a duplicate functionCallId', async () => {
    const store = makeStore(
      customSpec({
        agentFn: { allowedCallers: 'agentOnly', returnType: 'string', handler: () => 'ok' },
      }),
    )
    const message = {
      version: '1.0',
      callRendererFunction: {
        functionCallId: 'same',
        callFunction: { '@call': 'agentFn', catalogId: CUSTOM },
      },
    }
    expect(store.apply(message)).toEqual([])
    expect(store.apply(message)).toMatchObject([{ error: { code: 'INVALID_FUNCTION_CALL' } }])
    await flush()
    expect(store.drainMessages()).toEqual([
      { version: '1.0', rendererFunctionResponse: { functionCallId: 'same', value: 'ok' } },
    ])
  })

  it('routes schema-only UI functions to the agent and caches the correlated result', () => {
    const store = makeStore(
      customSpec({
        remoteValue: { allowedCallers: 'rendererOrAgent', returnType: 'string' },
      }),
    )
    create(store, 's', { dataModel: { name: 'Ada' } })
    const inner = getA2uiV1InnerStore(store)
    const reports = []
    const ctx: ResolveContext = {
      data: inner.surface('s')!.data,
      scope: '',
      locale: '',
      openUrl: () => {},
      report: (error) => reports.push(error),
      surfaceId: 's',
      catalogId: CUSTOM,
      caller: 'renderer',
      strictFunctions: true,
      functionSpec: inner.functionSpec,
      isLocalFunction: inner.isLocalFunction,
      remoteCall: inner.remoteCall,
    }
    const call = {
      call: 'remoteValue',
      catalogId: CUSTOM,
      args: { value: { path: '/name' } },
    }
    expect(resolveDynamic(call, ctx)).toBeUndefined()
    const [request] = store.drainMessages()
    expect(request).toMatchObject({
      callAgentFunction: {
        surfaceId: 's',
        callFunction: { '@call': 'remoteValue', catalogId: CUSTOM, args: { value: 'Ada' } },
      },
    })
    const functionCallId =
      request && 'callAgentFunction' in request ? request.callAgentFunction.functionCallId : ''
    expect(
      store.apply({
        version: '1.0',
        agentFunctionResponse: { functionCallId, value: 'resolved' },
      }),
    ).toEqual([])
    expect(resolveDynamic(call, ctx)).toBe('resolved')
    expect(
      store.apply({
        version: '1.0',
        agentFunctionResponse: { functionCallId, value: 'again' },
      }),
    ).toMatchObject([{ error: { code: 'INVALID_FUNCTION_CALL' } }])
    expect(reports).toEqual([])
  })

  it('fails remote calls once on timeout', async () => {
    vi.useFakeTimers()
    try {
      const store = makeStore(
        customSpec({
          remoteValue: { allowedCallers: 'rendererOrAgent', returnType: 'string' },
        }),
        { remoteTimeoutMs: 10 },
      )
      create(store)
      const inner = getA2uiV1InnerStore(store)
      const ctx: ResolveContext = {
        data: inner.surface('s')!.data,
        scope: '',
        locale: '',
        openUrl: () => {},
        report: () => {},
        surfaceId: 's',
        catalogId: CUSTOM,
        strictFunctions: true,
        functionSpec: inner.functionSpec,
        isLocalFunction: inner.isLocalFunction,
        remoteCall: inner.remoteCall,
      }
      resolveDynamic({ call: 'remoteValue', catalogId: CUSTOM, args: {} }, ctx)
      const [request] = store.drainMessages()
      const functionCallId =
        request && 'callAgentFunction' in request ? request.callAgentFunction.functionCallId : ''
      await vi.advanceTimersByTimeAsync(10)
      expect(store.drainMessages()).toMatchObject([
        { error: { functionCallId, code: 'EXECUTION_ERROR' } },
      ])
      expect(
        store.apply({
          version: '1.0',
          agentFunctionResponse: { functionCallId, value: 'late' },
        }),
      ).toMatchObject([{ error: { code: 'INVALID_FUNCTION_CALL' } }])
    } finally {
      vi.useRealTimers()
    }
  })

  it('reports @index outside a template as EXECUTION_ERROR', async () => {
    const store = makeStore()
    store.apply({
      version: '1.0',
      callRendererFunction: {
        functionCallId: 'index',
        callFunction: { '@call': '@index', catalogId: A2UI_V1_BASIC_CATALOG_ID },
      },
    })
    await flush()
    expect(store.drainMessages()).toMatchObject([
      { rendererFunctionResponse: { functionCallId: 'index', error: { code: 'EXECUTION_ERROR' } } },
    ])
  })
})

describe('A2UI v1.0 official renderer-to-agent schema', () => {
  const expectOfficial = (message: unknown) => {
    expect(officialRendererErrors(message), JSON.stringify(message)).toEqual([])
  }

  it('validates returned validation/generic errors and renderer function responses', async () => {
    const store = makeStore(
      customSpec({
        agentFn: { allowedCallers: 'agentOnly', returnType: 'string', handler: () => 'ok' },
      }),
    )
    for (const error of store.apply(null)) expectOfficial(error)
    for (const error of store.apply({
      version: '1.0',
      updateComponents: { surfaceId: 'missing', components: [{}] },
    }))
      expectOfficial(error)
    store.apply({
      version: '1.0',
      callRendererFunction: {
        functionCallId: 'official-response',
        callFunction: { '@call': 'agentFn', catalogId: CUSTOM },
      },
    })
    await flush()
    for (const message of store.drainMessages()) expectOfficial(message)
  })

  it('validates agent calls and correlated remote failures', () => {
    const store = makeStore(
      customSpec({
        remoteValue: { allowedCallers: 'rendererOrAgent', returnType: 'string' },
      }),
    )
    create(store)
    const inner = getA2uiV1InnerStore(store)
    const ctx: ResolveContext = {
      data: inner.surface('s')!.data,
      scope: '',
      locale: '',
      openUrl: () => {},
      report: () => {},
      surfaceId: 's',
      catalogId: CUSTOM,
      strictFunctions: true,
      functionSpec: inner.functionSpec,
      isLocalFunction: inner.isLocalFunction,
      remoteCall: inner.remoteCall,
    }
    resolveDynamic({ call: 'remoteValue', catalogId: CUSTOM, args: {} }, ctx)
    const [request] = store.drainMessages()
    expectOfficial(request)
    const functionCallId =
      request && 'callAgentFunction' in request ? request.callAgentFunction.functionCallId : ''
    store.apply({
      version: '1.0',
      agentFunctionResponse: {
        functionCallId,
        error: { code: 'EXECUTION_ERROR', message: 'Failed remotely.' },
      },
    })
    for (const message of store.drainMessages()) expectOfficial(message)
  })
})

describe('A2UI v1.0 dynamic data values', () => {
  it('evaluates normalized calls recursively but keeps path/call dictionaries literal', () => {
    const store = makeStore()
    create(store, 's', {
      dataModel: {
        name: 'Ada',
        dynamic: {
          '@call': 'formatString',
          catalogId: A2UI_V1_BASIC_CATALOG_ID,
          args: { value: 'Hello ${/name}' },
        },
        nested: {
          message: {
            '@call': 'formatString',
            catalogId: A2UI_V1_BASIC_CATALOG_ID,
            args: { value: 'Welcome ${/name}' },
          },
        },
        literal: { path: '/secret', call: 'literal' },
      },
    })
    const inner = getA2uiV1InnerStore(store)
    const ctx: ResolveContext = {
      data: inner.surface('s')!.data,
      scope: '',
      locale: '',
      openUrl: () => {},
      report: () => {},
      surfaceId: 's',
      catalogId: A2UI_V1_BASIC_CATALOG_ID,
      strictFunctions: true,
      functionSpec: inner.functionSpec,
      isLocalFunction: inner.isLocalFunction,
      remoteCall: inner.remoteCall,
      normalizeDataValue: inner.normalizeDataValue,
    }
    expect(resolveDynamic({ path: '/dynamic' }, ctx)).toBe('Hello Ada')
    expect(resolveDynamic({ path: '/nested' }, ctx)).toEqual({ message: 'Welcome Ada' })
    const literal = resolveDynamic({ path: '/literal' }, ctx)
    expect(literal).toEqual({ path: '/secret', call: 'literal' })
    expect(isBinding(literal)).toBe(false)
    expect(isFunctionCall(literal)).toBe(false)
  })

  it('denies agentOnly calls discovered through data without executing them', () => {
    const handler = vi.fn(() => 'secret')
    const store = makeStore({
      ...customSpec({
        formatString: basicV1Functions.formatString!,
        agentFn: { allowedCallers: 'agentOnly', returnType: 'string', handler },
      }),
      localFunctions: ['formatString'],
    })
    create(store, 's', {
      dataModel: {
        hidden: {
          '@call': 'formatString',
          catalogId: CUSTOM,
          args: { value: '${agentFn()}' },
        },
      },
    })
    const inner = getA2uiV1InnerStore(store)
    const reports = []
    const ctx: ResolveContext = {
      data: inner.surface('s')!.data,
      scope: '',
      locale: '',
      openUrl: () => {},
      report: (error) => reports.push(error),
      surfaceId: 's',
      catalogId: CUSTOM,
      caller: 'renderer',
      strictFunctions: true,
      functionSpec: inner.functionSpec,
      isLocalFunction: inner.isLocalFunction,
      remoteCall: inner.remoteCall,
      normalizeDataValue: inner.normalizeDataValue,
    }
    expect(resolveDynamic({ path: '/hidden' }, ctx)).toBeUndefined()
    expect(handler).not.toHaveBeenCalled()
    expect(reports).toMatchObject([{ error: { code: 'EXPRESSION_ERROR' } }])
  })
})

describe('A2UI v1.0 formatString static validation', () => {
  it('rejects nested agentOnly and unknown system calls before execution', () => {
    const handler = vi.fn(() => 'secret')
    const store = makeStore({
      ...customSpec({
        formatString: basicV1Functions.formatString!,
        agentFn: { allowedCallers: 'agentOnly', returnType: 'string', handler },
      }),
      localFunctions: ['formatString'],
    })
    const template = (value: string) => ({
      '@call': 'formatString',
      catalogId: CUSTOM,
      args: { value },
    })
    expect(
      create(store, 's', {
        components: [customComponent({ value: template('${agentFn()}') })],
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED' } }])
    expect(
      create(store, 'other', {
        components: [customComponent({ value: template('${@unknown()}') })],
      }),
    ).toMatchObject([{ error: { code: 'VALIDATION_FAILED' } }])
    expect(handler).not.toHaveBeenCalled()
  })
})

describe('A2UI v1.0 composition constraints', () => {
  const constrained = () => ({
    ...customSpec(),
    composition: {
      Custom: { allowedParents: ['Surface', 'Column'], allowedChildren: ['Text'] },
    },
  })

  it('revalidates child-before-parent batches and allowedParents on later updates', () => {
    const store = makeStore(constrained())
    expect(
      create(store, 's', {
        components: [
          customComponent({ id: 'custom' }),
          { id: 'root', component: 'Column', children: ['custom'] },
        ],
      }),
    ).toEqual([])
    const errors = store.apply({
      version: '1.0',
      updateComponents: {
        surfaceId: 's',
        components: [{ id: 'root', component: 'Row', children: ['custom'] }],
      },
    })
    expect(errors).toMatchObject([{ error: { code: 'UNALLOWED_PARENT', path: '/components/0' } }])
    for (const error of errors) expect(officialRendererErrors(error)).toEqual([])
  })

  it('enforces allowedChildren and the implicit Surface parent', () => {
    const store = makeStore(constrained())
    expect(
      create(store, 's', {
        components: [
          customComponent({ id: 'root', children: ['text'] }),
          { id: 'text', component: 'Text', text: 'ok' },
        ],
      }),
    ).toEqual([])
    const errors = store.apply({
      version: '1.0',
      updateComponents: {
        surfaceId: 's',
        components: [
          customComponent({ id: 'root', children: ['column'] }),
          { id: 'column', component: 'Column', children: [] },
        ],
      },
    })
    expect(errors).toMatchObject([
      { error: { code: 'UNALLOWED_CHILD', path: '/components/0/children' } },
    ])

    const rootStore = makeStore({
      ...customSpec(),
      composition: { Custom: { allowedParents: ['Column'] } },
    })
    expect(
      create(rootStore, 'rooted', {
        components: [customComponent({ id: 'root' })],
      }),
    ).toMatchObject([{ error: { code: 'UNALLOWED_PARENT' } }])
  })
})
