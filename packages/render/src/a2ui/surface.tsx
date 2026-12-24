'use client'
// Renders one A2UI surface from an `A2uiStore`. Every component is its own `A2uiNode`, which
// subscribes only to the signals it reads, so a data change re-renders the nodes bound to it
// and not their siblings. Everything a node reads (ids, props, data) came from an agent.
import { useSignals } from '@cascivo/core'
import { Skeleton } from '@cascivo/react'
import React from 'react'
import type { ComponentType, ReactNode } from 'react'
import { a2uiComponents } from '../a2ui-catalog-data'
import { basicTable } from './basic-spec'
import { componentMap } from '../component-map'
import { checkPropValue, checkUrls, isSafeUrl, URL_KEYS } from '../prop-check'
import type { ValidationError } from '../prop-check'
import { propSchemas } from '../prop-schemas'
import { hasTranslationRef, isBinding, isDynamicRef, isFunctionCall } from './catalog-spec'
import { A2uiDataError } from './data-model'
import { isTrustedGesture } from './gesture'
import { callFunction, coerceBoolean, coerceDynamic, resolveDynamic } from './functions'
import type { ResolveContext } from './functions'
import { A2UI_CATALOG_ID, actionMessage, errorMessage, isRecord } from './messages'
import type { A2uiActionMessage, A2uiComponent, A2uiErrorMessage } from './messages'
import { A2uiPathError, resolvePath } from './pointer'
import type { A2uiStore, A2uiSurfaceState } from './store'
import { TWO_WAY, twoWayEmpty, twoWayValue } from './two-way'

export interface AdapterInput {
  readonly component: A2uiComponent
  readonly protocolVersion?: '1.0'
  /** The resolved value; a URL key that fails `isSafeUrl` is `undefined`. */
  prop(name: string): unknown
  accessibility(): unknown
  /**
   * Renders other nodes, a Skeleton for each id that has not arrived. Call it at most once, while
   * the adapter runs, with every id the adapter needs; place each returned node once. A second or
   * later call renders nothing (see `split`).
   */
  children(ids: readonly string[]): ReactNode[]
  /**
   * A child list, a component id or text, by the shape of the slot's value. Call it at most once
   * per name, while the adapter runs; place each returned node once (see `split`).
   */
  slot(name: string): ReactNode
  /**
   * Resolves a dynamic value nested inside a prop (a `{path}` binding or a function call, such as
   * a Tabs title), as `prop` does for a top-level one; errors are reported once per surface.
   * It does NOT URL-check: use it only for values rendered as text, and `prop()` or
   * `isSafeUrl` for anything that reaches a URL sink (href, src, window.open).
   */
  resolve(value: unknown): unknown
  /** The `component` type of node `id`, or undefined until it arrives; reactive. */
  typeOf(id: string): string | undefined
  /**
   * Node `id` as the agent sent it (validated by the store), or undefined until it arrives;
   * reactive. Its values are raw: read them through `resolve`.
   */
  componentOf(id: string): A2uiComponent | undefined
  /** Set only when `prop` is a `{path}` binding: writes to the bound path. */
  writer(prop: string): ((value: unknown) => void) | undefined
  /**
   * Set only when `prop` holds an Action: dispatches it. Hand it the event that triggered it
   * (pass it as the handler itself): an action whose functionCall is `openUrl` opens only for
   * a trusted click, key or pointerup event.
   */
  action(prop: string): ((event?: unknown) => void) | undefined
  /** Messages of the `checks` whose condition is not true. */
  failingChecks(): readonly string[]
  /**
   * Reports an error, once per code and message for the surface; put the component id in
   * `message` for one report per component.
   */
  report(code: string, message: string): void
}

export type A2uiAdapter = (input: AdapterInput) => ReactNode

export interface A2uiRenderCatalog {
  readonly id: string
  readonly protocolVersion?: '1.0'
  readonly kind?: 'basic'
  adapter(component: string): A2uiAdapter | undefined
}

export interface A2uiSurfaceProps {
  store: A2uiStore
  surfaceId: string
  catalogs: readonly A2uiRenderCatalog[]
  onAction?: (
    message: A2uiActionMessage,
    metadata: { a2uiClientDataModel?: ReturnType<A2uiStore['clientDataModel']> },
  ) => void
  onError?: (message: A2uiErrorMessage) => void
  openUrl?: (url: string) => void
  locale?: string
  fallback?: ReactNode
}

interface Env {
  readonly store: A2uiStore
  readonly surface: A2uiSurfaceState
  readonly catalogs: readonly A2uiRenderCatalog[]
  readonly locale: string
  readonly onAction: A2uiSurfaceProps['onAction']
  readonly openUrl: (url: string) => void
  /** Every call reaches `onError`: for errors raised by a user's action. */
  report(e: A2uiErrorMessage): void
  /** Reaches `onError` once per `key` for the surface: for errors found while rendering. */
  reportOnce(key: string, e: A2uiErrorMessage): void
  renderError(id: string, message: string): void
}

// Per surface, the keys of the render-time errors already reported. A render can run any
// number of times (and a host that sets state in `onError` causes another), so an error found
// while rendering must reach `onError` once, or it loops. Keyed by the surface object so the
// set lives exactly as long as the surface (a re-created surface starts clean) and survives
// re-mounts of <A2uiSurface>, which a component-local ref would not.
const reportedRenderErrors = new WeakMap<A2uiSurfaceState, Set<string>>()

/** Identifies one render-time error: its code, the component it concerns, and where. */
const errorKey = (e: A2uiErrorMessage, componentId: string): string =>
  `${e.error.code}|${componentId}|${e.error.path ?? e.error.message}`

function defaultOpenUrl(url: string): void {
  if (isSafeUrl(url)) window.open(url, '_blank', 'noopener,noreferrer')
}

const hasOwn = (record: object, key: string): boolean => Object.hasOwn(record, key)

/** Whether the page has transient user activation; true where the API is missing. */
function hasUserActivation(): boolean {
  return typeof navigator !== 'undefined' && navigator.userActivation
    ? navigator.userActivation.isActive
    : true
}

function isTemplate(value: unknown): value is { componentId: string; path: string } {
  return (
    isRecord(value) && typeof value['componentId'] === 'string' && typeof value['path'] === 'string'
  )
}

/**
 * How a node's render budget is shared (maxRenderNodes, R19/R20). The surface root gets
 * `maxRenderNodes`; a node spends 1 and splits the remaining R = budget - 1 among its children
 * without any shared counter, so the bound holds however React schedules the renders:
 *
 * 1. Takers: during one adapter call, each `slot(name)` call on a prop holding children (a
 *    child id list, a template, or a component id in an arity-one slot; text excluded) is one
 *    taker, and one `children(ids)` call is one taker. Taker k of the T actually used gets
 *    `split(R, T, k)`, ordered as the slots' props, then `children()` last. Nothing is reserved
 *    for a call the adapter does not make.
 * 2. Within a taker: its m children (list entries, template items, or `children()` ids) get
 *    `split(share, m, i)`.
 * 3. Once per render: a second `slot(name)` for the same name, a second `children()`, or either
 *    call after the adapter has returned takes no share; it renders nothing and reports one
 *    RENDER_ERROR. The shares are fixed when the adapter returns (children render after it),
 *    so a level never hands out more than R and the total is at most `maxRenderNodes` for any
 *    adapter that places each returned node at most once, however many times it calls these.
 *    A node placed twice renders its subtree twice on one share, which the bound cannot see.
 *
 * `split(total, n, i)` is `floor(total / n)` plus 1 for the first `total mod n` children, so a
 * long list is truncated at its end rather than dropped whole. A node rendered with budget < 1
 * renders nothing and reports one RENDER_ERROR for the surface.
 */
function split(total: number, n: number, i: number): number {
  return Math.floor(total / n) + (i < total % n ? 1 : 0)
}

function makeInput(
  component: A2uiComponent,
  scope: string,
  path: readonly Ancestor[],
  env: Env,
  budget: number,
  catalog: A2uiRenderCatalog,
): { readonly input: AdapterInput; seal(): void } {
  const { data, id: surfaceId } = env.surface
  // Render-time resolution reports once per error; dispatch-time (a click) reports each time.
  const reportOnce = (e: A2uiErrorMessage): void => env.reportOnce(errorKey(e, component.id), e)
  const base = {
    data,
    scope,
    locale: env.locale,
    openUrl: env.openUrl,
    surfaceId,
    catalogId: component.catalogId ?? catalog.id,
    caller: 'renderer' as const,
    strictFunctions: catalog.protocolVersion === '1.0',
    functionSpec: env.store.functionSpec,
    isLocalFunction: env.store.isLocalFunction,
    remoteCall: env.store.remoteCall,
    normalizeDataValue: env.store.normalizeDataValue,
  }
  // openUrl needs a user gesture: while rendering it only reports (validation refuses it
  // outside an action, but a bound formatString template can still name it).
  const renderCtx: ResolveContext = {
    ...base,
    openUrl: () =>
      reportOnce(errorMessage('FUNCTION_ERROR', surfaceId, 'openUrl only runs from an action.')),
    report: reportOnce,
    userActivation: false,
  }
  // openUrl at dispatch: only an action's top-level `functionCall` gets the opener, and only
  // when its handler got a trusted gesture on the control. Anything else resolved at dispatch
  // (an event's context, another call's args, a formatString expansion that composes the call
  // at run time, past any text scan) is refused. An action also dispatches without a click:
  // closing a Modal by writing its bound `open` fires onClose with no event, while transient
  // activation from an earlier click may still be live. Errors are reported once: such a
  // dispatch is the agent's doing and can repeat.
  const dispatchCtx: ResolveContext = {
    ...base,
    openUrl: () =>
      reportOnce(
        errorMessage(
          'FUNCTION_ERROR',
          surfaceId,
          "openUrl only runs as an action's top-level functionCall.",
        ),
      ),
    report: env.report,
    userActivation: false,
  }
  // Activation is an extra gate where the API exists; without it (older browsers, jsdom) the
  // trusted event is the gate.
  const openerCtx = (event: unknown): ResolveContext => ({
    ...base,
    openUrl: (url) => {
      const refusal = !isTrustedGesture(event)
        ? 'openUrl needs a user gesture on the control.'
        : !hasUserActivation()
          ? 'openUrl needs a user gesture.'
          : undefined
      if (refusal === undefined) return env.openUrl(url)
      reportOnce(errorMessage('FUNCTION_ERROR', surfaceId, refusal))
    },
    report: env.report,
    userActivation: isTrustedGesture(event) && hasUserActivation(),
  })
  const raw = (name: string): unknown =>
    hasOwn(component.props, name) ? component.props[name] : undefined
  const resolve = (value: unknown): unknown => resolveDynamic(value, renderCtx)
  const pathError = (e: unknown, at: string, report: (e: A2uiErrorMessage) => void): void => {
    if (e instanceof A2uiDataError) return report(errorMessage(e.code, surfaceId, e.message))
    if (!(e instanceof A2uiPathError)) throw e
    report(errorMessage('INVALID_PATH', surfaceId, e.message, at))
  }

  const info = hasOwn(a2uiComponents, component.component)
    ? a2uiComponents[component.component]
    : undefined
  // The prop schemas that validated this surface's literals type its bound values too; only a
  // surface of the cascivo catalog has them (a basic `Text` is not a cascivo `Text`).
  const schemas =
    catalog.id === A2UI_CATALOG_ID && hasOwn(propSchemas, component.component)
      ? (propSchemas[component.component] ?? [])
      : []
  /** Why a resolved bound value does not fit data prop `name`, or undefined when it does. */
  const boundMismatch = (name: string, resolved: unknown): string | undefined => {
    if (info !== undefined && (hasOwn(info.slots, name) || info.events.includes(name))) {
      return undefined
    }
    const schema = schemas.find((p) => p.name === name)
    if (schema === undefined) return undefined
    if (hasTranslationRef(resolved)) {
      return `Invalid value for "${name}": a {$t} translation ref is not resolved from data.`
    }
    if (
      schema.enum === undefined &&
      schema.primitives === undefined &&
      schema.shape === undefined
    ) {
      // Untyped (a ReactNode, a callback): only text is safe to hand to React.
      return typeof resolved === 'string' || typeof resolved === 'number'
        ? undefined
        : `Invalid type for "${name}" — expected string | number, got ${resolved === null ? 'null' : Array.isArray(resolved) ? 'array' : typeof resolved}.`
    }
    const errors: ValidationError[] = []
    checkPropValue(schema, resolved, name, name, errors)
    return errors[0]?.message
  }
  const arityOf = (name: string): 'one' | 'many' | undefined =>
    info !== undefined && hasOwn(info.slots, name) ? info.slots[name]?.arity : undefined
  const holdsChildren = (name: string, value: unknown): boolean =>
    Array.isArray(value) ||
    isTemplate(value) ||
    (typeof value === 'string' && arityOf(name) === 'one')
  const childSlots = Object.keys(component.props).filter((k) =>
    holdsChildren(k, component.props[k]),
  )
  // The share-takers this render used: child-holding slots by name, and one children() call.
  // Local to this render's input, so nothing is carried across renders.
  const remaining = budget - 1
  const slotsCalled = new Set<string>()
  let childrenCalled = false
  let sealed = false
  let takers: readonly (string | null)[] | undefined
  /** The share of taker `key` (a slot name, or null for children()); fixes the takers. */
  const shareOf = (key: string | null): number => {
    sealed = true
    takers ??= [...childSlots.filter((k) => slotsCalled.has(k)), ...(childrenCalled ? [null] : [])]
    return split(remaining, takers.length, takers.indexOf(key))
  }
  const refuse = (key: string, message: string): void =>
    env.reportOnce(
      `RENDER_ERROR|#${key}`,
      errorMessage('RENDER_ERROR', surfaceId, `Component "${component.id}": ${message}`),
    )
  /** Whether a slot or children() call may take a share; reports why not. */
  const take = (what: string, taken: boolean): boolean => {
    if (sealed) {
      refuse(`late:${what}`, `${what} must be called while the adapter renders.`)
      return false
    }
    if (taken) {
      refuse(
        `once:${what}`,
        `${what} may be called once per render; the second call renders nothing.`,
      )
      return false
    }
    return true
  }

  // Keyed by position too, so an agent listing an id twice does not collide React keys.
  const child = (id: string, index: number, share: () => number): ReactNode => (
    <A2uiNode
      key={`${id}#${index}`}
      id={id}
      scope={scope}
      ancestors={path}
      env={env}
      budget={share}
    />
  )

  const template = (componentId: string, at: string, share: () => number): ReactNode => {
    let abs: string
    let items: unknown
    try {
      abs = resolvePath(at, scope)
      items = data.read(abs).value
    } catch (e) {
      pathError(e, at, reportOnce)
      return null
    }
    if (!Array.isArray(items)) return null
    const prefix = abs.replace(/\/$/, '')
    return items.map((_, i) => (
      <A2uiNode
        key={`${componentId}#${i}`}
        id={componentId}
        scope={`${prefix}/${i}`}
        ancestors={path}
        env={env}
        budget={() => split(share(), items.length, i)}
      />
    ))
  }

  const input: AdapterInput = {
    component,
    ...(catalog.protocolVersion === '1.0' ? { protocolVersion: catalog.protocolVersion } : {}),
    accessibility() {
      const value =
        component.accessibility ??
        (catalog.protocolVersion === '1.0' ? undefined : raw('accessibility'))
      if (!isRecord(value)) return value
      // fromEntries defines own properties, so an agent's `__proto__` key stays a plain key.
      return Object.fromEntries(
        Object.entries(value).map(([k, v]) => {
          const resolved = resolve(v)
          if (catalog.protocolVersion !== '1.0') return [k, resolved]
          if (k === 'hidden') return [k, coerceBoolean(resolved)]
          if (k === 'label' || k === 'description') {
            return [k, coerceDynamic('string', resolved)]
          }
          return [k, resolved]
        }),
      )
    },
    prop(name) {
      const value = raw(name)
      let resolved = resolve(value)
      const kind =
        catalog.protocolVersion === '1.0' &&
        catalog.kind === 'basic' &&
        hasOwn(basicTable, component.component)
          ? basicTable[component.component]?.props[name]
          : undefined
      if (
        kind === 'dynString' ||
        kind === 'dynNumber' ||
        kind === 'dynBool' ||
        kind === 'dynStringList'
      ) {
        resolved = coerceDynamic(
          kind === 'dynString'
            ? 'string'
            : kind === 'dynNumber'
              ? 'number'
              : kind === 'dynBool'
                ? 'boolean'
                : 'stringList',
          resolved,
        )
      }
      if (URL_KEYS.has(name)) {
        return typeof resolved === 'string' && isSafeUrl(resolved) ? resolved : undefined
      }
      // Literals were checked by the store; data the agent bound in, or a call computed, was not.
      if (!isDynamicRef(value) || resolved === undefined) return resolved
      if (typeof resolved === 'object' && resolved !== null) {
        const unsafe: ValidationError[] = []
        checkUrls(resolved, name, name, unsafe)
        if (unsafe.length > 0) return undefined
      }
      const reason = boundMismatch(name, resolved)
      if (reason === undefined) return resolved
      reportOnce(
        errorMessage(
          'RENDER_ERROR',
          surfaceId,
          `Component "${component.id}": bound value dropped. ${reason}`,
        ),
      )
      return undefined
    },
    children(ids) {
      if (!take('children()', childrenCalled)) return ids.map(() => null)
      childrenCalled = true
      return ids.map((id, i) => child(id, i, () => split(shareOf(null), ids.length, i)))
    },
    resolve(value) {
      return resolve(value)
    },
    typeOf(id) {
      return env.surface.component(id).value?.component
    },
    componentOf(id) {
      return env.surface.component(id).value
    },
    slot(name) {
      const value = raw(name)
      if (value === undefined) return undefined
      if (holdsChildren(name, value)) {
        if (!take(`slot("${name}")`, slotsCalled.has(name))) return null
        slotsCalled.add(name)
        const share = (): number => shareOf(name)
        if (isTemplate(value)) return template(value.componentId, value.path, share)
        if (Array.isArray(value)) {
          const ids = value.filter((id): id is string => typeof id === 'string')
          return ids.map((id, i) => child(id, i, () => split(share(), ids.length, i)))
        }
        // holdsChildren left only a component id in an arity-one slot.
        return typeof value === 'string' ? child(value, 0, share) : null
      }
      // Only a string or number is text; an object bound in from the data model would crash React.
      const text = resolve(value)
      return typeof text === 'string' || typeof text === 'number' ? text : undefined
    },
    writer(prop) {
      const value = raw(prop)
      if (!isBinding(value) || !isRecord(value)) return undefined
      const at = value['path']
      if (typeof at !== 'string') return undefined
      return (next) => {
        try {
          const written =
            catalog.protocolVersion === '1.0' && env.store.literalDataValue !== undefined
              ? env.store.literalDataValue(next)
              : next
          data.write(resolvePath(at, scope), written)
        } catch (e) {
          pathError(e, at, env.report)
        }
      }
    },
    action(prop) {
      const value = raw(prop)
      if (!isRecord(value)) return undefined
      const event = value['event']
      if (isRecord(event) && typeof event['name'] === 'string') {
        const name = event['name']
        const context = isRecord(event['context']) ? event['context'] : {}
        return (trigger) => {
          // Resolved at dispatch, so the context carries what the user sees now.
          const ctx = { ...openerCtx(trigger), openUrl: dispatchCtx.openUrl }
          const resolved = Object.fromEntries(
            Object.entries(context).map(([k, v]) => [k, resolveDynamic(v, ctx)]),
          )
          const userMessage = resolveDynamic(event['userMessage'], ctx)
          const message = actionMessage({
            name,
            surfaceId,
            sourceComponentId: component.id,
            context: resolved,
            ...(typeof userMessage === 'string' || typeof userMessage === 'number'
              ? { userMessage: String(userMessage) }
              : {}),
            ...(component.catalogId === undefined ? {} : { catalogId: component.catalogId }),
            ...(isRecord(value['metadata']) ? { metadata: value['metadata'] } : {}),
          })
          // Only this surface's model: the spec sends a model only to the server that made it.
          const model = env.surface.sendDataModel ? env.store.clientDataModel(surfaceId) : undefined
          env.onAction?.(message, model === undefined ? {} : { a2uiClientDataModel: model })
        }
      }
      const call = value['functionCall']
      if (!isFunctionCall(call) || !isRecord(call)) return undefined
      if (call['call'] === 'openUrl') {
        const args = isRecord(call['args']) ? call['args'] : {}
        return (event) => {
          // Its args resolve without the opener, so a call nested in them cannot open.
          const catalogId =
            typeof call['catalogId'] === 'string' ? call['catalogId'] : base.catalogId
          const url = resolveDynamic(args['url'], { ...dispatchCtx, catalogId })
          callFunction('openUrl', { url }, { ...openerCtx(event), catalogId })
        }
      }
      // resolveDynamic resolves the call's args and runs it through callFunction.
      return (event) =>
        void resolveDynamic(call, { ...openerCtx(event), openUrl: dispatchCtx.openUrl })
    },
    failingChecks() {
      const checks =
        component.checks ?? (catalog.protocolVersion === '1.0' ? undefined : raw('checks'))
      if (!Array.isArray(checks)) return []
      if (catalog.protocolVersion !== '1.0') {
        return checks.flatMap((rule: unknown) =>
          isRecord(rule) &&
          typeof rule['message'] === 'string' &&
          resolve(rule['condition']) !== true
            ? [rule['message']]
            : [],
        )
      }
      return checks.flatMap((rule: unknown) => {
        if (!isRecord(rule)) return []
        const condition = rule['condition']
        const resolved = resolve(condition)
        if (coerceBoolean(resolved)) return []
        const resultMessage =
          isRecord(resolved) && typeof resolved['message'] === 'string'
            ? resolved['message']
            : undefined
        const fallback = typeof rule['message'] === 'string' ? rule['message'] : undefined
        const message = isFunctionCall(condition)
          ? (fallback ?? resultMessage)
          : (resultMessage ?? fallback)
        return [message ?? 'Validation failed.']
      })
    },
    report(code, message) {
      // Keyed by code and message only, as documented: an adapter that wants one report per
      // component puts the id in its message.
      env.reportOnce(`${code}|#report|${message}`, errorMessage(code, surfaceId, message))
    },
  }
  return {
    input,
    seal() {
      sealed = true
    },
  }
}

interface NodeProps {
  readonly id: string
  readonly scope: string
  /** Every node from the root to this one, excluding it. */
  readonly ancestors: readonly Ancestor[]
  readonly env: Env
  /** Nodes this subtree may render, itself included; read when the node renders (see `split`). */
  readonly budget: () => number
}

interface Ancestor {
  readonly id: string
  readonly scope: string
}

/**
 * Whether rendering `id` in `scope` under `ancestors` is a cycle. Take the nearest ancestor
 * with the same id, in scope S0. The node is legitimate recursion only when `scope` strictly
 * descends S0: `scope` starts with `S0 + '/'`, or S0 is the root scope '' and `scope` is not.
 * That is a template walking tree data (`children` of each item), bounded by the data.
 * Anything else repeats the id at the same depth of the data, or at a sibling or unrelated
 * path (a template over an ABSOLUTE path re-entering itself), which would otherwise render
 * every ordering of the list's items; it is a cycle. maxRenderDepth stays the backstop.
 */
function isCycle(id: string, scope: string, ancestors: readonly Ancestor[]): boolean {
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const a = ancestors[i]!
    if (a.id !== id) continue
    const descends = a.scope === '' ? scope !== '' : scope.startsWith(`${a.scope}/`)
    return !descends
  }
  return false
}

function A2uiNode({ id, scope, ancestors, env, budget }: NodeProps): ReactNode {
  useSignals()
  if (isCycle(id, scope, ancestors)) {
    env.renderError(id, `Component "${id}" is its own ancestor; the cycle is not rendered.`)
    return null
  }
  const max = env.store.limits.maxRenderDepth
  if (ancestors.length >= max) {
    env.renderError(id, `Component "${id}" is nested deeper than maxRenderDepth (${max}).`)
    return null
  }
  const nodes = budget()
  if (nodes < 1) {
    const limit = env.store.limits.maxRenderNodes
    // One report per surface, whichever ids run out.
    env.reportOnce(
      'RENDER_ERROR|#maxRenderNodes',
      errorMessage(
        'RENDER_ERROR',
        env.surface.id,
        `The surface exceeds the render-node limit (maxRenderNodes ${limit}); the rest is not rendered.`,
      ),
    )
    return null
  }
  const component = env.surface.component(id).value
  if (component === undefined) return <Skeleton />
  // Keyed by component type: when an agent swaps the type behind an id the body remounts, so
  // an adapter that calls hooks never sees another adapter's hook order.
  return (
    <A2uiBoundary
      key={`${id}:${component.catalogId ?? env.surface.catalogId}:${component.component}`}
      component={component}
      env={env}
    >
      <A2uiBody
        component={component}
        scope={scope}
        path={[...ancestors, { id, scope }]}
        env={env}
        budget={nodes}
      />
    </A2uiBoundary>
  )
}

interface BoundaryProps {
  readonly component: A2uiComponent
  readonly env: Env
  readonly children: ReactNode
}

/**
 * Catches a throw while one node renders (a catalog adapter, an adopter's custom adapter or a
 * component handed data it cannot take), so it renders nothing instead of unmounting the
 * host's tree, and its siblings keep rendering. A class, because only a class can be an error
 * boundary; its only state is whether the current component failed.
 */
interface BoundaryState {
  readonly failed: boolean
  /** The component the state is about; an update of it from the agent retries the render. */
  readonly of: A2uiComponent
}

class A2uiBoundary extends React.Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false, of: this.props.component }
  /** Set while failed: stops watching the data model for the write that retries the render. */
  private unwatch: (() => void) | undefined

  override componentDidUpdate(): void {
    // An update of the component from the agent cleared the failure first.
    if (this.state.failed || this.unwatch === undefined) return
    this.unwatch()
    this.unwatch = undefined
  }

  override componentWillUnmount(): void {
    this.unwatch?.()
    this.unwatch = undefined
  }

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { failed: true }
  }

  static getDerivedStateFromProps(
    props: BoundaryProps,
    state: BoundaryState,
  ): BoundaryState | null {
    return state.of === props.component ? null : { failed: false, of: props.component }
  }

  override componentDidCatch(error: unknown): void {
    const { component, env } = this.props
    // The crash may come from data (a value the component cannot take), so retry after the
    // next write to the surface's model. Watched only while failed: a healthy node subscribes
    // to the paths it reads, not to every write.
    this.unwatch?.()
    const root = env.surface.data.root
    const at = root.peek()
    this.unwatch = root.subscribe((value) => {
      if (value === at) return
      this.unwatch?.()
      this.unwatch = undefined
      this.setState({ failed: false })
    })
    let text = 'unexpected error'
    try {
      if (error instanceof Error && typeof error.message === 'string') text = error.message
    } catch {
      // A hostile thrown value must not escape the boundary.
    }
    // Keyed without the message by design: a node that crashes again after a retry, with the
    // same or another error, is not re-reported, so a crash loop cannot flood `onError`.
    env.reportOnce(
      `RENDER_ERROR|${component.id}|#crash`,
      errorMessage(
        'RENDER_ERROR',
        env.surface.id,
        `Component "${component.id}" failed to render: ${text}`,
      ),
    )
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}

interface BodyProps {
  readonly component: A2uiComponent
  readonly scope: string
  readonly path: readonly Ancestor[]
  readonly env: Env
  readonly budget: number
}

function withAccessibility(out: ReactNode, input: AdapterInput): ReactNode {
  const value = input.accessibility()
  if (!isRecord(value)) return out
  const hidden = value['hidden'] === true ? true : undefined
  const live =
    value['live'] === 'polite' || value['live'] === 'assertive' ? value['live'] : undefined
  const description = typeof value['description'] === 'string' ? value['description'] : undefined
  if (hidden === undefined && live === undefined && description === undefined) return out
  const props = {
    'aria-hidden': hidden,
    'aria-live': live,
    'aria-description': description,
  }
  if (React.isValidElement<Record<string, unknown>>(out) && out.type !== React.Fragment) {
    return React.cloneElement(out, props)
  }
  return (
    <span
      style={{ display: 'contents' }}
      aria-hidden={hidden}
      aria-live={live}
      aria-description={description}
    >
      {out}
    </span>
  )
}

/** Runs the adapter; its own component so the signals the adapter reads re-render only it. */
function A2uiBody({ component, scope, path, env, budget }: BodyProps): ReactNode {
  useSignals()
  void env.store.revision?.value
  const catalogId = component.catalogId ?? env.surface.catalogId
  const catalog = env.catalogs.find((candidate) => candidate.id === catalogId)
  const adapter = catalog?.adapter(component.component)
  if (catalog === undefined || adapter === undefined) {
    env.renderError(
      component.id,
      `Catalog "${catalogId}" cannot render "${component.component}" (component "${component.id}").`,
    )
    return null
  }
  const { input, seal } = makeInput(component, scope, path, env, budget, catalog)
  const out = adapter(input)
  // Children render after this returns, so every share is fixed by the calls made above.
  seal()
  return withAccessibility(out, input)
}

/** Renders the surface `surfaceId` of `store`, drawing components through `catalogs`. */
export function A2uiSurface({
  store,
  surfaceId,
  catalogs,
  onAction,
  onError,
  openUrl,
  locale = '',
  fallback,
}: A2uiSurfaceProps): ReactNode {
  useSignals()
  // Read so a surface created after mount re-renders this component.
  void store.surfaceIds.value
  const surface = store.surface(surfaceId)
  if (surface === undefined || !surface.hasRoot.value) return fallback ?? null

  // Deferred: errors are found while rendering, and a host that sets state in `onError`
  // must not update another component mid-render.
  const report = (e: A2uiErrorMessage): void => {
    if (onError !== undefined) queueMicrotask(() => onError(e))
  }
  const reportOnce = (key: string, e: A2uiErrorMessage): void => {
    let seen = reportedRenderErrors.get(surface)
    if (seen === undefined) {
      seen = new Set()
      reportedRenderErrors.set(surface, seen)
    }
    if (seen.has(key)) return
    seen.add(key)
    report(e)
  }
  // Once per id, whatever the reason (a cycle, too deep, no adapter).
  const renderError = (id: string, message: string): void =>
    reportOnce(`RENDER_ERROR|${id}`, errorMessage('RENDER_ERROR', surface.id, message))

  const env: Env = {
    store,
    surface,
    catalogs,
    locale,
    onAction,
    openUrl: openUrl ?? defaultOpenUrl,
    report,
    reportOnce,
    renderError,
  }
  return (
    <A2uiNode
      id="root"
      scope=""
      ancestors={[]}
      env={env}
      budget={() => store.limits.maxRenderNodes}
    />
  )
}

// ---- The cascivo catalog --------------------------------------------------------------------

function renderGeneric(
  name: string,
  Comp: ComponentType<Record<string, unknown>>,
  input: AdapterInput,
): ReactNode {
  const info = hasOwn(a2uiComponents, name) ? a2uiComponents[name] : undefined
  const slots = info?.slots ?? {}
  const events = info?.events ?? []
  const schemas = hasOwn(propSchemas, name) ? (propSchemas[name] ?? []) : []
  const declares = (prop: string): boolean => schemas.some((s) => s.name === prop)

  const twoWay = hasOwn(TWO_WAY, name) ? TWO_WAY[name] : undefined
  const write = twoWay === undefined ? undefined : input.writer(twoWay.prop)

  // A required data prop that resolves to undefined (its binding has no data yet, or a type
  // mismatch dropped it, already reported) would crash the component; wait for it instead.
  // Read reactively, so the component renders once the data arrives. Before any slot() call,
  // so a placeholder takes no render budget. A bound two-way prop gets its empty value below.
  const data = new Map<string, unknown>()
  for (const s of schemas) {
    if (!s.required || hasOwn(slots, s.name) || events.includes(s.name)) continue
    if (twoWay !== undefined && write !== undefined && s.name === twoWay.prop) continue
    const value = input.prop(s.name)
    if (value === undefined) return <Skeleton />
    data.set(s.name, value)
  }

  const props: Record<string, unknown> = {}
  for (const key of Object.keys(input.component.props)) {
    if (input.protocolVersion !== '1.0' && (key === 'checks' || key === 'accessibility')) {
      continue
    }
    // Slots and events win over a same-named data prop, as in the catalog spec.
    if (hasOwn(slots, key)) props[key] = input.slot(key)
    else if (events.includes(key)) {
      const handler = input.action(key)
      if (handler !== undefined) props[key] = handler
    } else if (declares(key)) props[key] = data.has(key) ? data.get(key) : input.prop(key)
  }

  if (twoWay !== undefined && write !== undefined) {
    if (props[twoWay.prop] === undefined) props[twoWay.prop] = twoWayEmpty(name, props)
    const dispatch = input.action(twoWay.event)
    // Write first, so an Action on the same event resolves its context against the new value.
    props[twoWay.event] = (arg: unknown) => {
      write(twoWayValue(name, arg))
      dispatch?.()
    }
  }

  const failing = input.failingChecks()[0]
  if (failing !== undefined) {
    if (name === 'Button') props['disabled'] = true
    if (declares('error') && (props['error'] === undefined || props['error'] === '')) {
      props['error'] = failing
    }
  }

  const a11y = input.accessibility()
  if (
    isRecord(a11y) &&
    typeof a11y['label'] === 'string' &&
    declares('ariaLabel') &&
    props['ariaLabel'] === undefined
  ) {
    props['ariaLabel'] = a11y['label']
  }

  return React.createElement(Comp, props)
}

/** Draws every cascivo component through its manifest: data props, slots, events, checks. */
export const cascivoCatalog: A2uiRenderCatalog = {
  id: A2UI_CATALOG_ID,
  adapter(component) {
    const Comp = hasOwn(componentMap, component) ? componentMap[component] : undefined
    if (Comp === undefined) return undefined
    return (input) => renderGeneric(component, Comp, input)
  },
}
