import {
  A2UI_COMPONENT_ACCESSIBILITY,
  A2UI_COMPONENT_CATALOG,
  A2UI_COMPONENT_CHECKS,
  A2UI_COMPONENT_METADATA,
  A2UI_LITERAL,
  isRecord,
} from '../messages'
import { isBinding, isFunctionCall } from '../catalog-spec'
import type { A2uiCatalogSpec } from '../catalog-spec'
import { templateFunctionNames } from '../functions'
import { A2UI_V1_BASIC_CATALOG_ID } from './spec'

const IDENTIFIER = /^[\p{XID_Start}_][\p{XID_Continue}]*$/u
const RESERVED = /^@([^@]|$)/

export interface V1WireLimits {
  readonly maxIdLength: number
  readonly maxTraversalDepth: number
  readonly maxExpressionDepth: number
}

export interface V1WireIssue {
  readonly code: string
  readonly message: string
  readonly path?: string
}

export type V1WireResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issue: V1WireIssue }

const ok = <T>(value: T): V1WireResult<T> => ({ ok: true, value })
const fail = <T>(code: string, message: string, path?: string): V1WireResult<T> => ({
  ok: false,
  issue: { code, message, ...(path === undefined ? {} : { path }) },
})

export function createV1Wire(catalogs: readonly A2uiCatalogSpec[], limits: V1WireLimits) {
  const catalog = (id: string): A2uiCatalogSpec | undefined =>
    catalogs.find((candidate) => candidate.id === id)

  function metadata(value: unknown, path: string): V1WireIssue | undefined {
    if (!isRecord(value))
      return { code: 'VALIDATION_FAILED', message: 'Metadata must be an object.', path }
    if (Object.keys(value).some((key) => key !== 'extensions')) {
      return { code: 'VALIDATION_FAILED', message: 'Metadata only accepts extensions.', path }
    }
    const extensions = value['extensions']
    if (extensions === undefined) return undefined
    if (!isRecord(extensions)) {
      return { code: 'VALIDATION_FAILED', message: 'Metadata extensions must be an object.', path }
    }
    for (const key of Object.keys(extensions)) {
      if (!IDENTIFIER.test(key) || key.startsWith('a2ui_')) {
        return {
          code: 'VALIDATION_FAILED',
          message: `Invalid or reserved extension key "${key}".`,
          path: `${path}/extensions/${key}`,
        }
      }
    }
    return undefined
  }

  function dynamic(
    input: unknown,
    path: string,
    _surfaceId: string,
    defaultCatalogId: string | undefined,
  ): V1WireResult<unknown> {
    function visit(
      value: unknown,
      at: string,
      structural: number,
      expression: number,
      identifiers: boolean,
    ): V1WireResult<unknown> {
      if (structural > limits.maxTraversalDepth || expression > limits.maxExpressionDepth) {
        return fail('EXECUTION_ERROR', 'Dynamic value exceeds the evaluation depth limit.', at)
      }
      if (Array.isArray(value)) {
        const out: unknown[] = []
        for (const [index, item] of value.entries()) {
          const result = visit(item, `${at}/${index}`, structural + 1, expression, false)
          if (!result.ok) return result
          out.push(result.value)
        }
        return ok(out)
      }
      if (!isRecord(value)) return ok(value)

      const keys = Object.keys(value)
      const reserved = keys.filter((key) => RESERVED.test(key))
      if (reserved.length > 0) {
        if (hasOwn(value, '@path')) {
          if (keys.length !== 1 || typeof value['@path'] !== 'string') {
            return fail('VALIDATION_FAILED', 'A data binding only accepts a string @path.', at)
          }
          return ok({ path: value['@path'] })
        }
        if (hasOwn(value, '@call')) {
          if (keys.some((key) => key !== '@call' && key !== 'catalogId' && key !== 'args')) {
            return fail('VALIDATION_FAILED', 'Unknown key in function call.', at)
          }
          const call = value['@call']
          if (typeof call !== 'string' || (call !== '@index' && !IDENTIFIER.test(call))) {
            return fail('VALIDATION_FAILED', 'Invalid function name.', `${at}/@call`)
          }
          const explicit = value['catalogId']
          if (explicit !== undefined && (typeof explicit !== 'string' || explicit === '')) {
            return fail(
              'VALIDATION_FAILED',
              'Function catalogId must be a non-empty string.',
              `${at}/catalogId`,
            )
          }
          const catalogId = explicit ?? defaultCatalogId
          if (call !== '@index' && catalogId === undefined) {
            return fail(
              'VALIDATION_FAILED',
              'Function call has no explicit or surface default catalogId.',
              at,
            )
          }
          if (catalogId !== undefined && catalog(catalogId) === undefined) {
            return fail('UNSUPPORTED_CATALOG', `Catalog "${catalogId}" is not supported.`, at)
          }
          const rawArgs = value['args']
          if (rawArgs !== undefined && !isRecord(rawArgs)) {
            return fail('VALIDATION_FAILED', 'Function args must be an object.', `${at}/args`)
          }
          const args: Record<string, unknown> = {}
          for (const [key, arg] of Object.entries(rawArgs ?? {})) {
            if (!IDENTIFIER.test(key)) {
              return fail(
                'VALIDATION_FAILED',
                `Invalid function argument name "${key}".`,
                `${at}/args/${key}`,
              )
            }
            const result = visit(arg, `${at}/args/${key}`, structural + 1, expression + 1, false)
            if (!result.ok) return result
            args[key] = result.value
          }
          return ok({
            call,
            ...(catalogId === undefined ? {} : { catalogId }),
            args,
          })
        }
        return fail('VALIDATION_FAILED', `Unknown reserved key "${reserved[0]}".`, at)
      }

      const entries: [string, unknown][] = []
      const seen = new Set<string>()
      for (const [key, child] of Object.entries(value)) {
        const literalKey = key.startsWith('@@') ? key.slice(1) : key
        if (identifiers && !IDENTIFIER.test(literalKey)) {
          return fail('VALIDATION_FAILED', `Invalid property name "${literalKey}".`, `${at}/${key}`)
        }
        if (seen.has(literalKey)) {
          return fail('VALIDATION_FAILED', `Duplicate literal key "${literalKey}".`, at)
        }
        seen.add(literalKey)
        const result = visit(child, `${at}/${key}`, structural + 1, expression, false)
        if (!result.ok) return result
        entries.push([literalKey, result.value])
      }
      const out = Object.fromEntries(entries)
      Object.defineProperty(out, A2UI_LITERAL, { value: true })
      return ok(out)
    }

    return visit(input, path, 0, 0, false)
  }

  function staticIssue(
    value: unknown,
    caller: 'renderer' | 'agent',
    path: string,
  ): V1WireIssue | undefined {
    function callIssue(
      name: string,
      catalogId: string | undefined,
      at: string,
    ): V1WireIssue | undefined {
      if (name === '@index') return undefined
      const spec = catalogId === undefined ? undefined : catalog(catalogId)
      const fn = spec?.functions?.[name]
      if (caller === 'renderer') {
        if (spec === undefined) {
          return {
            code: 'UNSUPPORTED_CATALOG',
            message: `Catalog "${catalogId ?? ''}" is not supported.`,
            path: at,
          }
        }
        if (fn?.allowedCallers === 'agentOnly') {
          return {
            code: 'VALIDATION_FAILED',
            message: `Function "${name}" is agentOnly and cannot be bound to renderer UI.`,
            path: at,
          }
        }
        return undefined
      }
      const local =
        fn?.handler !== undefined ||
        (catalogId !== undefined && spec?.localFunctions?.includes(name) === true)
      if (
        spec === undefined ||
        fn === undefined ||
        !local ||
        fn.allowedCallers === 'rendererOnly' ||
        (fn.allowedCallers === undefined && spec.protocolVersion === '1.0')
      ) {
        return {
          code: 'INVALID_FUNCTION_CALL',
          message: `Function "${name}" is not registered for agent invocation.`,
          path: at,
        }
      }
      return undefined
    }

    function visit(current: unknown, at: string): V1WireIssue | undefined {
      if (Array.isArray(current)) {
        for (const [index, item] of current.entries()) {
          const issue = visit(item, `${at}/${index}`)
          if (issue !== undefined) return issue
        }
        return undefined
      }
      if (!isRecord(current)) return undefined
      if (isFunctionCall(current)) {
        const name = current['call']
        const catalogId =
          typeof current['catalogId'] === 'string' ? current['catalogId'] : undefined
        if (typeof name === 'string') {
          const issue = callIssue(name, catalogId, at)
          if (issue !== undefined) return issue
        }
        const args = current['args']
        if (name === 'formatString' && isRecord(args) && typeof args['value'] === 'string') {
          for (const nested of templateFunctionNames(args['value'])) {
            if (nested.startsWith('@') && nested !== '@index') {
              return {
                code: 'VALIDATION_FAILED',
                message: `Unknown system function "${nested}".`,
                path: `${at}/args/value`,
              }
            }
            const issue = callIssue(nested, catalogId, `${at}/args/value`)
            if (issue !== undefined) return issue
          }
        }
        return visit(args, `${at}/args`)
      }
      if (isBinding(current)) return undefined
      for (const [key, child] of Object.entries(current)) {
        const issue = visit(child, `${at}/${key}`)
        if (issue !== undefined) return issue
      }
      return undefined
    }

    return visit(value, path)
  }

  function component(
    input: unknown,
    index: number,
    surfaceId: string,
    defaultCatalogId: string | undefined,
  ): V1WireResult<unknown> {
    const path = `/components/${index}`
    if (!isRecord(input)) return fail('VALIDATION_FAILED', 'Component must be an object.', path)
    const id = input['id']
    const name = input['component']
    if (typeof id !== 'string' || !IDENTIFIER.test(id) || id.length > limits.maxIdLength) {
      return fail(
        'VALIDATION_FAILED',
        'Component id must be a UAX #31 identifier within the ID length limit.',
        `${path}/id`,
      )
    }
    if (typeof name !== 'string' || !IDENTIFIER.test(name) || name === 'Surface') {
      return fail(
        'VALIDATION_FAILED',
        'Component name must be a UAX #31 identifier other than Surface.',
        `${path}/component`,
      )
    }
    const explicit = input['@catalogId']
    if (explicit !== undefined && (typeof explicit !== 'string' || explicit === '')) {
      return fail(
        'VALIDATION_FAILED',
        'Component @catalogId must be a non-empty string.',
        `${path}/@catalogId`,
      )
    }
    const catalogId = explicit ?? defaultCatalogId
    if (catalogId === undefined) {
      return fail(
        'VALIDATION_FAILED',
        'Component has no explicit or surface default catalogId.',
        path,
      )
    }
    const spec = catalog(catalogId)
    if (spec === undefined) {
      return fail('UNSUPPORTED_CATALOG', `Catalog "${catalogId}" is not supported.`, path)
    }

    const props: Record<string, unknown> = {}
    let accessibility: unknown
    let checks: unknown
    let componentMetadata: unknown
    for (const [key, value] of Object.entries(input)) {
      if (key === 'id' || key === 'component' || key === '@catalogId') continue
      if (key === '@accessibility' || key === '@checks' || key === '@metadata') {
        if (key === '@metadata') {
          const issue = metadata(value, `${path}/${key}`)
          if (issue !== undefined) return fail(issue.code, issue.message, issue.path)
          componentMetadata = value
          continue
        }
        const result = dynamic(value, `${path}/${key}`, surfaceId, defaultCatalogId)
        if (!result.ok) return result
        if (key === '@accessibility') {
          if (!isRecord(result.value))
            return fail('VALIDATION_FAILED', '@accessibility must be an object.', `${path}/${key}`)
          accessibility = result.value
        } else {
          if (!Array.isArray(result.value))
            return fail('VALIDATION_FAILED', '@checks must be an array.', `${path}/${key}`)
          checks = result.value
        }
        continue
      }
      if (RESERVED.test(key))
        return fail(
          'VALIDATION_FAILED',
          `Unknown reserved component key "${key}".`,
          `${path}/${key}`,
        )
      if (!IDENTIFIER.test(key))
        return fail(
          'VALIDATION_FAILED',
          `Invalid component property name "${key}".`,
          `${path}/${key}`,
        )
      const result = dynamic(value, `${path}/${key}`, surfaceId, defaultCatalogId)
      if (!result.ok) return result
      props[key] = result.value
    }

    const childProps = spec.childProps?.[name] ?? {}
    for (const [prop, arity] of Object.entries(childProps)) {
      const value = props[prop]
      if (value === undefined) continue
      const ids: unknown[] =
        arity === 'one'
          ? [value]
          : Array.isArray(value)
            ? value
            : isRecord(value) && hasOwn(value, 'componentId')
              ? [value['componentId']]
              : []
      for (const child of ids) {
        if (typeof child !== 'string' || !IDENTIFIER.test(child)) {
          return fail(
            'VALIDATION_FAILED',
            `Component reference "${prop}" must be a UAX #31 identifier.`,
            `${path}/${prop}`,
          )
        }
      }
    }
    if (catalogId === A2UI_V1_BASIC_CATALOG_ID && name === 'Tabs' && Array.isArray(props['tabs'])) {
      for (const tab of props['tabs']) {
        if (isRecord(tab) && (typeof tab['child'] !== 'string' || !IDENTIFIER.test(tab['child']))) {
          return fail(
            'VALIDATION_FAILED',
            'Tab child must be a UAX #31 identifier.',
            `${path}/tabs`,
          )
        }
      }
    }
    for (const actionProp of spec.actionProps?.[name] ?? []) {
      const action = props[actionProp]
      if (isRecord(action) && action['metadata'] !== undefined) {
        const issue = metadata(action['metadata'], `${path}/${actionProp}/metadata`)
        if (issue !== undefined) return fail(issue.code, issue.message, issue.path)
      }
    }

    const out = {
      id,
      component: name,
      ...props,
      [A2UI_COMPONENT_CATALOG]: catalogId,
      ...(accessibility === undefined ? {} : { [A2UI_COMPONENT_ACCESSIBILITY]: accessibility }),
      ...(checks === undefined ? {} : { [A2UI_COMPONENT_CHECKS]: checks }),
      ...(componentMetadata === undefined ? {} : { [A2UI_COMPONENT_METADATA]: componentMetadata }),
    }
    for (const [key, value] of Object.entries(props)) {
      const issue = staticIssue(value, 'renderer', `${path}/${key}`)
      if (issue !== undefined) return fail(issue.code, issue.message, issue.path)
    }
    if (accessibility !== undefined) {
      const issue = staticIssue(accessibility, 'renderer', `${path}/@accessibility`)
      if (issue !== undefined) return fail(issue.code, issue.message, issue.path)
    }
    if (checks !== undefined) {
      const issue = staticIssue(checks, 'renderer', `${path}/@checks`)
      if (issue !== undefined) return fail(issue.code, issue.message, issue.path)
    }
    return ok(out)
  }

  return { dynamic, component, staticIssue, metadata, catalog }
}

const hasOwn = (value: object, key: string): boolean => Object.hasOwn(value, key)
