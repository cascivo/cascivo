import type { ReadonlySignal } from '@cascivo/core'
import { isFunctionCall } from '../catalog-spec'
import type { A2uiCatalogSpec, A2uiFunctionSpec, A2uiRemoteRequest } from '../catalog-spec'
import { createDataModel } from '../data-model'
import type { DataModel } from '../data-model'
import { matchesReturnType, resolveDynamic } from '../functions'
import type { ResolveContext } from '../functions'
import { isRecord, markLiteralDataValue } from '../messages'
import type { A2uiComponent, A2uiErrorMessage } from '../messages'
import { createA2uiStore, DEFAULT_A2UI_LIMITS } from '../store'
import type { A2uiLimits, A2uiStore } from '../store'
import { A2UI_V1_VERSION } from './spec'
import type {
  A2uiV1Capabilities,
  A2uiV1ErrorMessage,
  A2uiV1RendererDataModel,
  A2uiV1RendererMessage,
} from './types'
import { createV1Wire } from './wire'
import type { V1WireIssue } from './wire'

export interface A2uiV1Limits extends A2uiLimits {
  readonly maxTraversalDepth: number
  readonly maxExpressionDepth: number
  readonly maxPendingFunctions: number
  readonly maxFunctionCache: number
  readonly remoteTimeoutMs: number
}

export const DEFAULT_A2UI_V1_LIMITS: Readonly<A2uiV1Limits> = Object.freeze({
  ...DEFAULT_A2UI_LIMITS,
  maxTraversalDepth: 50,
  maxExpressionDepth: 100,
  maxPendingFunctions: 100,
  maxFunctionCache: 1000,
  remoteTimeoutMs: 30_000,
})

export interface A2uiV1Store {
  apply(raw: unknown): A2uiV1ErrorMessage[]
  readonly surfaceIds: ReadonlySignal<readonly string[]>
  capabilities(): A2uiV1Capabilities
  rendererDataModel(surfaceId?: string): A2uiV1RendererDataModel | undefined
  dataModel(surfaceId: string): unknown
  defaultCatalogId(surfaceId: string): string | undefined
  readonly limits: A2uiV1Limits
  drainMessages(): A2uiV1RendererMessage[]
}

const innerStores = new WeakMap<A2uiV1Store, A2uiStore>()

export function getA2uiV1InnerStore(store: A2uiV1Store): A2uiStore {
  const inner = innerStores.get(store)
  if (inner === undefined) throw new Error('Unknown A2UI v1.0 store.')
  return inner
}

const VALIDATION_CODES: ReadonlySet<string> = new Set([
  'VALIDATION_FAILED',
  'UNALLOWED_PARENT',
  'UNALLOWED_CHILD',
])

function surfaceError(
  code: string,
  surfaceId: string,
  message: string,
  path?: string,
): A2uiV1ErrorMessage {
  return {
    version: A2UI_V1_VERSION,
    error: {
      code,
      message,
      surfaceId,
      ...(VALIDATION_CODES.has(code) ? { path: path ?? '' } : {}),
    },
  }
}

function functionError(code: string, functionCallId: string, message: string): A2uiV1ErrorMessage {
  return {
    version: A2UI_V1_VERSION,
    error: { code, message, functionCallId },
  }
}

function issueError(surfaceId: string, issue: V1WireIssue): A2uiV1ErrorMessage {
  return surfaceError(issue.code, surfaceId, issue.message, issue.path)
}

export function mapInnerError(error: A2uiErrorMessage): A2uiV1ErrorMessage {
  const code = error.error.code === 'SURFACE_EXISTS' ? 'INTEGRITY_ERROR' : error.error.code
  return surfaceError(code, error.error.surfaceId, error.error.message, error.error.path)
}

const unknownKey = (
  body: Record<string, unknown>,
  allowed: readonly string[],
): string | undefined => Object.keys(body).find((key) => !allowed.includes(key))

interface CacheEntry {
  readonly surfaceId: string
  readonly status: 'pending' | 'value' | 'error'
  readonly value?: unknown
}

interface PendingCall {
  readonly key: string
  readonly surfaceId: string
  readonly spec: A2uiFunctionSpec | undefined
  readonly timer: ReturnType<typeof setTimeout> | undefined
}

export function createA2uiV1Store(options: {
  catalogs: readonly A2uiCatalogSpec[]
  limits?: Partial<A2uiV1Limits>
}): A2uiV1Store {
  if (options.catalogs.length === 0) throw new Error('A2UI v1.0 needs at least one catalog.')
  const catalogIds = new Set<string>()
  for (const catalog of options.catalogs) {
    if (catalog.protocolVersion !== '1.0') {
      throw new Error(`Catalog "${catalog.id}" is not an A2UI v1.0 catalog.`)
    }
    if (catalogIds.has(catalog.id)) throw new Error(`Duplicate catalog "${catalog.id}".`)
    catalogIds.add(catalog.id)
    for (const [name, fn] of Object.entries(catalog.functions ?? {})) {
      if (
        fn.requiresUserActivation === true &&
        (fn.allowedCallers ?? 'rendererOnly') !== 'rendererOnly'
      ) {
        throw new Error(`Function "${name}" requires user activation and must be rendererOnly.`)
      }
    }
  }

  const limits: A2uiV1Limits = { ...DEFAULT_A2UI_V1_LIMITS, ...options.limits }
  const wire = createV1Wire(options.catalogs, limits)
  const defaults = new Map<string, string | undefined>()
  const sourceIndexes = new Map<string, Map<string, number>>()
  const outgoing: A2uiV1RendererMessage[] = []
  const cache = new Map<string, CacheEntry>()
  const pending = new Map<string, PendingCall>()
  const seenRendererCalls = new Set<string>()
  let nextCallId = 0

  const emit = (message: A2uiV1RendererMessage): void => {
    outgoing.push(message)
  }

  const respond = (
    functionCallId: string,
    result: { value: unknown } | { error: { code: string; message: string } },
  ): void => {
    emit({
      version: A2UI_V1_VERSION,
      rendererFunctionResponse: {
        functionCallId,
        ...('value' in result
          ? { value: result.value === undefined ? null : result.value }
          : { error: result.error }),
      },
    })
  }

  function cacheSet(key: string, entry: CacheEntry): void {
    if (!cache.has(key) && cache.size >= limits.maxFunctionCache) {
      const oldest = cache.keys().next().value
      if (typeof oldest === 'string') cache.delete(oldest)
    }
    cache.set(key, entry)
  }

  function settleRemote(
    functionCallId: string,
    result: { value: unknown } | { error: { code: string; message: string } },
  ): boolean {
    const call = pending.get(functionCallId)
    if (call === undefined) return false
    pending.delete(functionCallId)
    if (call.timer !== undefined) clearTimeout(call.timer)
    if ('error' in result) {
      cacheSet(call.key, { surfaceId: call.surfaceId, status: 'error', value: null })
      emit(functionError(result.error.code, functionCallId, result.error.message))
    } else {
      if (!matchesReturnType(call.spec?.returnType, result.value)) {
        const error = {
          code: 'INVALID_FUNCTION_CALL',
          message: `Function response "${functionCallId}" does not match its catalog returnType.`,
        }
        cacheSet(call.key, { surfaceId: call.surfaceId, status: 'error', value: null })
        emit(functionError(error.code, functionCallId, error.message))
      } else {
        cacheSet(call.key, { surfaceId: call.surfaceId, status: 'value', value: result.value })
      }
    }
    inner.invalidate?.()
    return true
  }

  function remote(request: A2uiRemoteRequest): unknown {
    if (request.caller !== 'renderer' || request.call.startsWith('@')) return undefined
    const surface = inner.surface(request.surfaceId)
    if (surface === undefined) return undefined
    const spec = wire.catalog(request.catalogId)?.functions?.[request.call]
    if (spec?.allowedCallers === 'agentOnly') return undefined
    if (spec?.requiresUserActivation === true && !request.userActivation) return undefined
    const argumentError = spec?.validateArgs?.(request.args)
    if (argumentError !== undefined) return undefined

    let key: string
    try {
      key = JSON.stringify([
        request.surfaceId,
        request.scope,
        request.catalogId,
        request.call,
        request.args,
      ])
    } catch {
      return null
    }
    const cached = cache.get(key)
    if (cached?.status === 'value') return cached.value
    if (cached?.status === 'error') return null
    if (cached?.status === 'pending') return undefined
    if (pending.size >= limits.maxPendingFunctions) {
      cacheSet(key, { surfaceId: request.surfaceId, status: 'error', value: null })
      emit(
        surfaceError('LIMIT_EXCEEDED', request.surfaceId, 'Too many pending agent function calls.'),
      )
      return null
    }

    const functionCallId = `cascivo_${(++nextCallId).toString(36)}`
    cacheSet(key, { surfaceId: request.surfaceId, status: 'pending' })
    const timer = setTimeout(() => {
      settleRemote(functionCallId, {
        error: { code: 'EXECUTION_ERROR', message: `Agent function "${request.call}" timed out.` },
      })
    }, limits.remoteTimeoutMs)
    pending.set(functionCallId, { key, surfaceId: request.surfaceId, spec, timer })
    emit({
      version: A2UI_V1_VERSION,
      callAgentFunction: {
        surfaceId: request.surfaceId,
        functionCallId,
        callFunction: {
          '@call': request.call,
          catalogId: request.catalogId,
          args: { ...request.args },
        },
      },
    })
    return undefined
  }

  const inner = createA2uiStore({
    catalogs: options.catalogs,
    limits,
    remoteCall: remote,
    normalizeDataValue(value, catalogId) {
      const normalized = wire.dynamic(value, '/data', '', catalogId)
      if (!normalized.ok) throw new Error(normalized.issue.message)
      return normalized.value
    },
    literalDataValue: markLiteralDataValue,
  })

  function compositionErrors(
    surfaceId: string,
    touched: ReadonlySet<string>,
  ): A2uiV1ErrorMessage[] {
    if (touched.size === 0) return []
    const components = inner.surface(surfaceId)?.components() ?? []
    const byId = new Map(components.map((component) => [component.id, component]))
    const indexes = sourceIndexes.get(surfaceId)
    const errors: A2uiV1ErrorMessage[] = []
    const seen = new Set<string>()
    const path = (component: A2uiComponent, suffix = ''): string =>
      `/components/${indexes?.get(component.id) ?? 0}${suffix}`
    const add = (
      code: 'UNALLOWED_PARENT' | 'UNALLOWED_CHILD',
      component: A2uiComponent,
      message: string,
      suffix = '',
    ): void => {
      const key = `${code}|${component.id}|${suffix}|${message}`
      if (seen.has(key)) return
      seen.add(key)
      errors.push(surfaceError(code, surfaceId, message, path(component, suffix)))
    }
    const constraint = (component: A2uiComponent) =>
      wire.catalog(component.catalogId ?? '')?.composition?.[component.component]
    const check = (parent: A2uiComponent, child: A2uiComponent, prop: string): void => {
      if (!touched.has(parent.id) && !touched.has(child.id)) return
      const parentRule = constraint(parent)?.allowedChildren
      if (parentRule !== undefined && !parentRule.includes(child.component)) {
        add(
          'UNALLOWED_CHILD',
          parent,
          `Component "${parent.component}" does not allow child "${child.component}".`,
          `/${prop}`,
        )
      }
      const childRule = constraint(child)?.allowedParents
      if (childRule !== undefined && !childRule.includes(parent.component)) {
        add(
          'UNALLOWED_PARENT',
          child,
          `Component "${child.component}" does not allow parent "${parent.component}".`,
        )
      }
    }
    for (const parent of components) {
      if (parent.id === 'root' && touched.has(parent.id)) {
        const rule = constraint(parent)?.allowedParents
        if (rule !== undefined && !rule.includes('Surface')) {
          add(
            'UNALLOWED_PARENT',
            parent,
            `Component "${parent.component}" does not allow parent "Surface".`,
          )
        }
      }
      const childProps = wire.catalog(parent.catalogId ?? '')?.childProps?.[parent.component] ?? {}
      for (const [prop, arity] of Object.entries(childProps)) {
        const value = parent.props[prop]
        const ids: string[] = []
        if (arity === 'one' && typeof value === 'string') ids.push(value)
        if (arity === 'many' && Array.isArray(value)) {
          for (const child of value) if (typeof child === 'string') ids.push(child)
        }
        if (isRecord(value) && typeof value['componentId'] === 'string') {
          ids.push(value['componentId'])
        }
        for (const id of ids) {
          const child = byId.get(id)
          if (child !== undefined) check(parent, child, prop)
        }
      }
    }
    return errors
  }

  function applyComponents(
    surfaceId: string,
    components: readonly unknown[],
  ): A2uiV1ErrorMessage[] {
    const errors: A2uiV1ErrorMessage[] = []
    const defaultCatalogId = defaults.get(surfaceId)
    const touched = new Set<string>()
    for (const [index, raw] of components.entries()) {
      const normalized = wire.component(raw, index, surfaceId, defaultCatalogId)
      if (!normalized.ok) {
        errors.push(issueError(surfaceId, normalized.issue))
        continue
      }
      const applied = inner.apply({
        version: 'v0.9',
        updateComponents: { surfaceId, components: [normalized.value] },
      })
      for (const error of applied) {
        const mapped = mapInnerError(error)
        const path = mapped.error.path?.replace('/components/0', `/components/${index}`)
        errors.push(surfaceError(mapped.error.code, surfaceId, mapped.error.message, path))
      }
      if (
        applied.length === 0 &&
        isRecord(normalized.value) &&
        typeof normalized.value['id'] === 'string'
      ) {
        const id = normalized.value['id']
        touched.add(id)
        const indexes = sourceIndexes.get(surfaceId) ?? new Map<string, number>()
        indexes.set(id, index)
        sourceIndexes.set(surfaceId, indexes)
      }
    }
    errors.push(...compositionErrors(surfaceId, touched))
    return errors
  }

  function callRenderer(body: Record<string, unknown>): A2uiV1ErrorMessage[] {
    const functionCallId = body['functionCallId']
    if (typeof functionCallId !== 'string' || functionCallId === '') {
      return [
        surfaceError(
          'VALIDATION_FAILED',
          '',
          'callRendererFunction.functionCallId must be a non-empty string.',
          '/callRendererFunction/functionCallId',
        ),
      ]
    }
    if (seenRendererCalls.has(functionCallId)) {
      return [functionError('INVALID_FUNCTION_CALL', functionCallId, 'Duplicate functionCallId.')]
    }
    seenRendererCalls.add(functionCallId)
    if (seenRendererCalls.size > limits.maxFunctionCache) {
      const oldest = seenRendererCalls.values().next().value
      if (typeof oldest === 'string') seenRendererCalls.delete(oldest)
    }

    const failCall = (code: string, message: string): A2uiV1ErrorMessage[] => {
      respond(functionCallId, { error: { code, message } })
      return []
    }
    const bad = unknownKey(body, ['surfaceId', 'functionCallId', 'callFunction'])
    if (bad !== undefined)
      return failCall('VALIDATION_FAILED', `Unknown key "${bad}" in callRendererFunction.`)
    const surfaceId = body['surfaceId']
    if (surfaceId !== undefined && (typeof surfaceId !== 'string' || surfaceId === '')) {
      return failCall(
        'VALIDATION_FAILED',
        'callRendererFunction.surfaceId must be a non-empty string.',
      )
    }
    const sid = typeof surfaceId === 'string' ? surfaceId : ''
    if (sid !== '' && inner.surface(sid) === undefined) {
      return failCall('INVALID_FUNCTION_CALL', `Surface "${sid}" does not exist.`)
    }
    const rawCall = body['callFunction']
    if (!isRecord(rawCall)) return failCall('VALIDATION_FAILED', 'callFunction must be an object.')
    if (typeof rawCall['catalogId'] !== 'string' || rawCall['catalogId'] === '') {
      return failCall(
        'VALIDATION_FAILED',
        'callRendererFunction.callFunction.catalogId is required.',
      )
    }
    const normalized = wire.dynamic(
      rawCall,
      '/callRendererFunction/callFunction',
      sid,
      defaults.get(sid),
    )
    if (!normalized.ok) return failCall(normalized.issue.code, normalized.issue.message)
    const staticIssue = wire.staticIssue(
      normalized.value,
      'agent',
      '/callRendererFunction/callFunction',
    )
    if (staticIssue !== undefined) return failCall(staticIssue.code, staticIssue.message)
    if (!isFunctionCall(normalized.value) || !isRecord(normalized.value)) {
      return failCall('INVALID_FUNCTION_CALL', 'callFunction must be a function call.')
    }
    const catalogId = rawCall['catalogId']
    const name = normalized.value['call']
    if (typeof catalogId !== 'string' || typeof name !== 'string') {
      return failCall('INVALID_FUNCTION_CALL', 'Invalid function call.')
    }
    const spec = wire.catalog(catalogId)?.functions?.[name]

    void (async () => {
      try {
        const reports: A2uiErrorMessage[] = []
        const active = sid === '' ? undefined : inner.surface(sid)
        if (sid !== '' && active === undefined) {
          respond(functionCallId, {
            error: { code: 'INVALID_FUNCTION_CALL', message: `Surface "${sid}" does not exist.` },
          })
          return
        }
        const data: DataModel =
          active?.data ?? createDataModel(undefined, { maxNodes: limits.maxDataNodes })
        const ctx: ResolveContext = {
          data,
          scope: '',
          locale: '',
          openUrl: () => {},
          report: (error) => reports.push(error),
          surfaceId: sid,
          catalogId,
          caller: 'agent',
          userActivation: false,
          strictFunctions: true,
          functionSpec: inner.functionSpec,
          isLocalFunction: inner.isLocalFunction,
          normalizeDataValue: inner.normalizeDataValue,
        }
        const value = await resolveDynamic(normalized.value, ctx)
        const report = reports[0]
        if (report !== undefined) {
          respond(functionCallId, {
            error: { code: report.error.code, message: report.error.message },
          })
          return
        }
        if (!matchesReturnType(spec?.returnType, value)) {
          respond(functionCallId, {
            error: {
              code: 'INVALID_FUNCTION_CALL',
              message: `Function "${name}" returned an invalid result.`,
            },
          })
          return
        }
        respond(functionCallId, { value: spec?.returnType === 'void' ? null : value })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Function execution failed.'
        respond(functionCallId, { error: { code: 'EXECUTION_ERROR', message } })
      }
    })()
    return []
  }

  function agentResponse(body: Record<string, unknown>): A2uiV1ErrorMessage[] {
    const functionCallId = body['functionCallId']
    if (typeof functionCallId !== 'string' || functionCallId === '') {
      return [
        surfaceError(
          'VALIDATION_FAILED',
          '',
          'agentFunctionResponse.functionCallId must be a non-empty string.',
          '/agentFunctionResponse/functionCallId',
        ),
      ]
    }
    const bad = unknownKey(body, ['functionCallId', 'value', 'error'])
    if (bad !== undefined)
      return [functionError('VALIDATION_FAILED', functionCallId, `Unknown key "${bad}".`)]
    const hasValue = Object.hasOwn(body, 'value')
    const hasError = Object.hasOwn(body, 'error')
    if (hasValue === hasError) {
      return [
        functionError(
          'VALIDATION_FAILED',
          functionCallId,
          'Function response needs exactly one of value or error.',
        ),
      ]
    }
    if (!pending.has(functionCallId)) {
      return [
        functionError(
          'INVALID_FUNCTION_CALL',
          functionCallId,
          'Unknown or already settled functionCallId.',
        ),
      ]
    }
    if (hasError) {
      const error = body['error']
      if (
        !isRecord(error) ||
        typeof error['code'] !== 'string' ||
        typeof error['message'] !== 'string'
      ) {
        return [
          functionError('VALIDATION_FAILED', functionCallId, 'Invalid function error payload.'),
        ]
      }
      settleRemote(functionCallId, { error: { code: error['code'], message: error['message'] } })
    } else {
      settleRemote(functionCallId, { value: body['value'] })
    }
    return []
  }

  function applyMessage(raw: unknown): A2uiV1ErrorMessage[] {
    if (!isRecord(raw))
      return [surfaceError('VALIDATION_FAILED', '', 'A2UI message must be an object.', '')]
    if (raw['version'] !== A2UI_V1_VERSION) {
      return [surfaceError('VALIDATION_FAILED', '', 'A2UI version must be "1.0".', '/version')]
    }
    const keys = Object.keys(raw)
    const kind = keys.find((key) => key !== 'version')
    if (
      keys.length !== 2 ||
      kind === undefined ||
      ![
        'createSurface',
        'updateComponents',
        'updateDataModel',
        'deleteSurface',
        'callRendererFunction',
        'agentFunctionResponse',
      ].includes(kind)
    ) {
      return [
        surfaceError(
          'VALIDATION_FAILED',
          '',
          'Expected version and exactly one A2UI message key.',
          '',
        ),
      ]
    }
    const body = raw[kind]
    if (!isRecord(body))
      return [surfaceError('VALIDATION_FAILED', '', `"${kind}" must be an object.`, `/${kind}`)]
    if (kind === 'callRendererFunction') return callRenderer(body)
    if (kind === 'agentFunctionResponse') return agentResponse(body)

    const surfaceId = body['surfaceId']
    if (
      typeof surfaceId !== 'string' ||
      surfaceId === '' ||
      surfaceId.length > limits.maxIdLength
    ) {
      return [
        surfaceError(
          'VALIDATION_FAILED',
          '',
          'surfaceId must be a non-empty string within the ID length limit.',
          `/${kind}/surfaceId`,
        ),
      ]
    }

    if (kind === 'deleteSurface') {
      const bad = unknownKey(body, ['surfaceId'])
      if (bad !== undefined)
        return [
          surfaceError(
            'VALIDATION_FAILED',
            surfaceId,
            `Unknown key "${bad}".`,
            `/deleteSurface/${bad}`,
          ),
        ]
      if (inner.surface(surfaceId) === undefined && !defaults.has(surfaceId)) return []
      const errors = inner
        .apply({ version: 'v0.9', deleteSurface: { surfaceId } })
        .map(mapInnerError)
      defaults.delete(surfaceId)
      sourceIndexes.delete(surfaceId)
      for (const [id, call] of pending) {
        if (call.surfaceId !== surfaceId) continue
        if (call.timer !== undefined) clearTimeout(call.timer)
        pending.delete(id)
      }
      for (const [key, entry] of cache) {
        if (entry.surfaceId === surfaceId) cache.delete(key)
      }
      return errors
    }

    if (kind === 'createSurface') {
      const bad = unknownKey(body, [
        'surfaceId',
        'catalogId',
        'sendDataModel',
        'components',
        'dataModel',
        'metadata',
      ])
      if (bad !== undefined)
        return [
          surfaceError(
            'VALIDATION_FAILED',
            surfaceId,
            `Unknown key "${bad}".`,
            `/createSurface/${bad}`,
          ),
        ]
      if (inner.surface(surfaceId) !== undefined || defaults.has(surfaceId)) {
        return [
          surfaceError('INTEGRITY_ERROR', surfaceId, `Surface "${surfaceId}" already exists.`),
        ]
      }
      const defaultCatalogId = body['catalogId']
      if (
        defaultCatalogId !== undefined &&
        (typeof defaultCatalogId !== 'string' || defaultCatalogId === '')
      ) {
        return [
          surfaceError(
            'VALIDATION_FAILED',
            surfaceId,
            'createSurface.catalogId must be a non-empty string.',
            '/createSurface/catalogId',
          ),
        ]
      }
      if (typeof defaultCatalogId === 'string' && wire.catalog(defaultCatalogId) === undefined) {
        return [
          surfaceError(
            'UNSUPPORTED_CATALOG',
            surfaceId,
            `Catalog "${defaultCatalogId}" is not supported.`,
          ),
        ]
      }
      const sendDataModel = body['sendDataModel']
      if (sendDataModel !== undefined && typeof sendDataModel !== 'boolean') {
        return [
          surfaceError(
            'VALIDATION_FAILED',
            surfaceId,
            'sendDataModel must be a boolean.',
            '/createSurface/sendDataModel',
          ),
        ]
      }
      if (body['metadata'] !== undefined) {
        const issue = wire.metadata(body['metadata'], '/createSurface/metadata')
        if (issue !== undefined) return [issueError(surfaceId, issue)]
      }
      const components = body['components']
      if (components !== undefined && (!Array.isArray(components) || components.length === 0)) {
        return [
          surfaceError(
            'VALIDATION_FAILED',
            surfaceId,
            'createSurface.components must be a non-empty array.',
            '/createSurface/components',
          ),
        ]
      }
      const dataModel = body['dataModel']
      if (dataModel !== undefined && !isRecord(dataModel)) {
        return [
          surfaceError(
            'VALIDATION_FAILED',
            surfaceId,
            'createSurface.dataModel must be an object.',
            '/createSurface/dataModel',
          ),
        ]
      }
      const firstExplicit = Array.isArray(components)
        ? components.find(
            (component) => isRecord(component) && typeof component['@catalogId'] === 'string',
          )
        : undefined
      const firstCatalog = isRecord(firstExplicit) ? firstExplicit['@catalogId'] : undefined
      const placeholder =
        defaultCatalogId ??
        (typeof firstCatalog === 'string' ? firstCatalog : options.catalogs[0]!.id)
      const created = inner.apply({
        version: 'v0.9',
        createSurface: {
          surfaceId,
          catalogId: placeholder,
          sendDataModel: sendDataModel === true,
        },
      })
      if (created.length > 0) return created.map(mapInnerError)
      defaults.set(surfaceId, typeof defaultCatalogId === 'string' ? defaultCatalogId : undefined)
      const errors: A2uiV1ErrorMessage[] = []
      if (dataModel !== undefined) {
        errors.push(
          ...inner
            .apply({
              version: 'v0.9',
              updateDataModel: { surfaceId, path: '/', value: dataModel },
            })
            .map(mapInnerError),
        )
      }
      if (Array.isArray(components)) errors.push(...applyComponents(surfaceId, components))
      return errors
    }

    if (inner.surface(surfaceId) === undefined) {
      return [
        surfaceError('SURFACE_NOT_FOUND', surfaceId, `Surface "${surfaceId}" does not exist.`),
      ]
    }
    if (kind === 'updateComponents') {
      const bad = unknownKey(body, ['surfaceId', 'components'])
      if (bad !== undefined)
        return [
          surfaceError(
            'VALIDATION_FAILED',
            surfaceId,
            `Unknown key "${bad}".`,
            `/updateComponents/${bad}`,
          ),
        ]
      const components = body['components']
      if (!Array.isArray(components) || components.length === 0) {
        return [
          surfaceError(
            'VALIDATION_FAILED',
            surfaceId,
            'updateComponents.components must be a non-empty array.',
            '/updateComponents/components',
          ),
        ]
      }
      return applyComponents(surfaceId, components)
    }

    const bad = unknownKey(body, ['surfaceId', 'path', 'value'])
    if (bad !== undefined)
      return [
        surfaceError(
          'VALIDATION_FAILED',
          surfaceId,
          `Unknown key "${bad}".`,
          `/updateDataModel/${bad}`,
        ),
      ]
    if (!Object.hasOwn(body, 'value')) {
      return [
        surfaceError(
          'VALIDATION_FAILED',
          surfaceId,
          'updateDataModel.value is required; use null to delete.',
          '/updateDataModel/value',
        ),
      ]
    }
    const path = body['path']
    if (path !== undefined && typeof path !== 'string') {
      return [
        surfaceError(
          'VALIDATION_FAILED',
          surfaceId,
          'updateDataModel.path must be a string.',
          '/updateDataModel/path',
        ),
      ]
    }
    return inner
      .apply({
        version: 'v0.9',
        updateDataModel: { surfaceId, path: path ?? '/', value: body['value'] },
      })
      .map(mapInnerError)
  }

  const store: A2uiV1Store = {
    apply(raw) {
      try {
        return applyMessage(raw)
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not apply message.'
        return [surfaceError('INVALID_MESSAGE', '', message)]
      }
    },
    surfaceIds: inner.surfaceIds,
    capabilities: () => ({
      '1.0': { supportedCatalogIds: options.catalogs.map((catalog) => catalog.id) },
    }),
    rendererDataModel(surfaceId) {
      const model = inner.clientDataModel(surfaceId)
      return model === undefined ? undefined : { version: '1.0', surfaces: model.surfaces }
    },
    dataModel: (surfaceId) => inner.surface(surfaceId)?.data.snapshot(),
    defaultCatalogId: (surfaceId) => defaults.get(surfaceId),
    limits,
    drainMessages: () => outgoing.splice(0, outgoing.length),
  }
  innerStores.set(store, inner)
  return store
}
