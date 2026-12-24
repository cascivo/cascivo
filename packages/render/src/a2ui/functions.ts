import { currentLocale } from '@cascivo/i18n'
import { isSafeUrl } from '../prop-check'
import { isBinding, isFunctionCall } from './catalog-spec'
import type { A2uiFunctionSpec, A2uiRemoteRequest } from './catalog-spec'
import type { DataModel } from './data-model'
import { A2UI_LITERAL, errorMessage, isRecord } from './messages'
import type { A2uiErrorMessage } from './messages'
import { A2uiPathError, resolvePath } from './pointer'

export interface ResolveContext {
  data: DataModel
  /** Template scope that relative paths resolve against; '' outside a template. */
  scope: string
  /** '' means the app's current locale. */
  locale: string
  openUrl: (url: string) => void
  report: (e: A2uiErrorMessage) => void
  surfaceId: string
  /** Internal, for deterministic tests; adopters leave it unset (runtime local zone). */
  timeZone?: string
  catalogId?: string
  caller?: 'renderer' | 'agent'
  userActivation?: boolean
  strictFunctions?: boolean
  functionSpec?: ((catalogId: string, name: string) => A2uiFunctionSpec | undefined) | undefined
  isLocalFunction?: ((catalogId: string, name: string) => boolean) | undefined
  remoteCall?: ((request: A2uiRemoteRequest) => unknown) | undefined
  normalizeDataValue?: ((value: unknown, catalogId: string | undefined) => unknown) | undefined
}

export const BASIC_FUNCTIONS: readonly string[] = [
  'required',
  'regex',
  'length',
  'numeric',
  'email',
  'formatString',
  'formatNumber',
  'formatCurrency',
  'formatDate',
  'pluralize',
  'openUrl',
  'and',
  'or',
  'not',
]

const MAX_DEPTH = 16
const MAX_REGEX_PATTERN = 256
const MAX_REGEX_INPUT = 256
const MAX_QUANTIFIERS = 2
const MAX_TEMPLATE = 10_000

// ---- Regex safety -------------------------------------------------------------------------

/**
 * JS has no linear-time regex engine, so the shapes that backtrack badly are refused before they
 * run: backreferences, a group holding a quantifier or an alternation that is itself repeated
 * (`(a+)+`, `(a|aa){2,}`; `(a|b)+` and `(\d{3})+` are refused too), and any pattern with more
 * than two quantifier tokens. Every quantifier that can match more than one way counts (`?`, `*`,
 * `+`, `{n,}`, `{n,m}`, greedy or lazy), because bounded ones such as `a{1,1000}` and optional
 * ones such as `a?a?a?aaa` backtrack just like `*`: n adjacent overlapping quantifiers cost up to
 * O(len^n). An exact `{n}` matches one way only, adds no choice point and is not counted (so
 * `^\d{3}-\d{3}-\d{4}$` is accepted); it still marks its group, so `(\d{3})+` stays refused.
 *
 * A repeat count above 99 (`a{0,1000}`) is refused for the same reason.
 *
 * Residual risk: with at most two quantifiers and no quantified group, an unanchored pattern
 * costs roughly O(len^3) at worst. V8 runs a regex cold (first execution, interpreted) about
 * 10x slower than warm. Measured cold: `(a)*(a)*b` 90 ms at 300 characters, 274 ms at 400,
 * 512 ms at 500, hence the 256-character input cap (about 60 ms cold).
 */
export function isSafeRegexPattern(pattern: string): boolean {
  if (pattern.length > MAX_REGEX_PATTERN) return false
  // One flag per open group: does it contain a quantifier or an alternation?
  const stack: boolean[] = []
  let inClass = false
  let quantifiers = 0
  // True right after a quantifier token, where a `?` is its lazy suffix, not another quantifier.
  let afterQuantifier = false
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]!
    const wasQuantifier = afterQuantifier
    afterQuantifier = false
    if (ch === '\\') {
      const next = pattern[i + 1]
      if (!inClass && next !== undefined && ((next >= '1' && next <= '9') || next === 'k')) {
        if (next !== 'k' || pattern[i + 2] === '<') return false
      }
      i++
      continue
    }
    if (inClass) {
      if (ch === ']') inClass = false
      continue
    }
    if (ch === '[') {
      inClass = true
      continue
    }
    if (ch === '(') {
      stack.push(false)
      // `(?:`, `(?=`, `(?!`, `(?<…` are group prefixes; their `?` is not a quantifier.
      if (pattern[i + 1] === '?') i++
      continue
    }
    if (ch === '|') {
      if (stack.length > 0) stack[stack.length - 1] = true
      continue
    }
    let isQuantifier = false
    // An exact `{n}` matches one way only, so it adds no choice point and is not counted.
    let exact = false
    if (ch === '*' || ch === '+' || (ch === '?' && !wasQuantifier)) isQuantifier = true
    else if (ch === '{') {
      const m = /^\{\d+(?:,\d*)?\}/.exec(pattern.slice(i, i + 24))
      if (m !== null) {
        // Unanchored, two `{0,1000}` cost ~400 ms on 1,000 characters; 100 keeps them near 30 ms.
        if (/\d{4,}|[1-9]\d{2,}/.test(m[0])) return false
        isQuantifier = true
        exact = !m[0].includes(',')
        i += m[0].length - 1
      }
    }
    if (isQuantifier) {
      if (!exact && ++quantifiers > MAX_QUANTIFIERS) return false
      afterQuantifier = true
      if (stack.length > 0) stack[stack.length - 1] = true
      continue
    }
    if (ch === ')') {
      const holds = stack.pop() ?? false
      if (holds) {
        const after = pattern[i + 1]
        if (after === '+' || after === '*' || after === '{') return false
        if (stack.length > 0) stack[stack.length - 1] = true
      }
    }
  }
  return true
}

// WHATWG `input[type=email]` valid e-mail address.
const EMAIL =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/

// ---- Formatting helpers -------------------------------------------------------------------

const localeOf = (ctx: ResolveContext): string => (ctx.locale === '' ? currentLocale() : ctx.locale)

function toNumber(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : undefined
}

const optInt = (v: unknown): number | undefined => {
  const n = toNumber(v)
  return n === undefined ? undefined : Math.min(20, Math.max(0, Math.trunc(n)))
}

function formatNumeric(
  args: Readonly<Record<string, unknown>>,
  ctx: ResolveContext,
  money: boolean,
) {
  const n = toNumber(args['value'])
  if (n === undefined) return ''
  const decimals = optInt(args['decimals'])
  const currency = args['currency']
  try {
    return new Intl.NumberFormat(localeOf(ctx), {
      ...(money
        ? { style: 'currency' as const, currency: typeof currency === 'string' ? currency : '' }
        : {}),
      ...(decimals === undefined
        ? {}
        : { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
      useGrouping: args['grouping'] !== false,
    }).format(n)
  } catch {
    return String(n)
  }
}

function formatDate(value: unknown, format: string, ctx: ResolveContext): string {
  const date =
    value instanceof Date ? value : new Date(typeof value === 'number' ? value : String(value))
  if (Number.isNaN(date.getTime())) return ''
  const locale = localeOf(ctx)
  const tz = ctx.timeZone === undefined ? {} : { timeZone: ctx.timeZone }
  try {
    const part = (opts: Intl.DateTimeFormatOptions, type: string, nu = false): string =>
      new Intl.DateTimeFormat(locale, {
        ...tz,
        ...opts,
        ...(nu ? { numberingSystem: 'latn' } : {}),
      })
        .formatToParts(date)
        .find((p) => p.type === type)?.value ?? ''
    const num = (opts: Intl.DateTimeFormatOptions, type: string): number =>
      Number(part({ ...opts, hourCycle: 'h23' }, type, true))
    const year = num({ year: 'numeric' }, 'year')
    const month = num({ month: 'numeric' }, 'month')
    const day = num({ day: 'numeric' }, 'day')
    const hour = num({ hour: 'numeric' }, 'hour')
    const minute = num({ minute: 'numeric' }, 'minute')
    const second = num({ second: 'numeric' }, 'second')
    const pad = (n: number) => String(n).padStart(2, '0')
    const h12 = hour % 12 === 0 ? 12 : hour % 12

    const token = (letter: string, count: number): string | undefined => {
      const key = letter.repeat(count)
      switch (key) {
        case 'yy':
          return pad(year % 100)
        case 'yyyy':
          return String(year).padStart(4, '0')
        case 'M':
          return String(month)
        case 'MM':
          return pad(month)
        case 'MMM':
          return part({ month: 'short' }, 'month')
        case 'MMMM':
          return part({ month: 'long' }, 'month')
        case 'd':
          return String(day)
        case 'dd':
          return pad(day)
        case 'E':
          return part({ weekday: 'short' }, 'weekday')
        case 'EEEE':
          return part({ weekday: 'long' }, 'weekday')
        case 'h':
          return String(h12)
        case 'hh':
          return pad(h12)
        case 'H':
          return String(hour)
        case 'HH':
          return pad(hour)
        case 'mm':
          return pad(minute)
        case 'ss':
          return pad(second)
        case 'a':
          return part({ hour: 'numeric', hour12: true }, 'dayPeriod')
        default:
          return undefined
      }
    }

    let out = ''
    for (let i = 0; i < format.length;) {
      const ch = format[i]!
      if (ch === "'") {
        if (format[i + 1] === "'") {
          out += "'"
          i += 2
          continue
        }
        let j = i + 1
        while (j < format.length) {
          if (format[j] === "'") {
            if (format[j + 1] === "'") {
              out += "'"
              j += 2
              continue
            }
            break
          }
          out += format[j]
          j++
        }
        i = j + 1
        continue
      }
      if (/[A-Za-z]/.test(ch)) {
        let j = i
        while (format[j] === ch) j++
        out += token(ch, j - i) ?? format.slice(i, j)
        i = j
        continue
      }
      out += ch
      i++
    }
    return out
  } catch {
    return ''
  }
}

// ---- Function dispatch --------------------------------------------------------------------

const bool = (v: unknown): boolean => v === true

export function coerceBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (isRecord(value) && typeof value['valid'] === 'boolean') return value['valid']
  if (typeof value === 'string') return value.toLowerCase() === 'true'
  if (typeof value === 'number') return value !== 0 && !Number.isNaN(value)
  return false
}

export function coerceDynamic(
  kind: 'string' | 'number' | 'boolean' | 'booleanList' | 'stringList',
  value: unknown,
): unknown {
  if (kind === 'boolean') return coerceBoolean(value)
  if (kind === 'booleanList') {
    return Array.isArray(value) ? value.map(coerceBoolean) : value
  }
  if (kind === 'string' && value !== null && value !== undefined && typeof value !== 'string') {
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value)
      } catch {
        return undefined
      }
    }
    return String(value)
  }
  return value
}

const VALIDATION_FUNCTIONS: ReadonlySet<string> = new Set([
  'required',
  'regex',
  'length',
  'numeric',
  'email',
])

export function matchesReturnType(type: A2uiFunctionSpec['returnType'], value: unknown): boolean {
  if (type === undefined || type === 'any') return true
  if (type === 'void') return value === undefined || value === null
  if (type === 'validationResult') return isRecord(value) && typeof value['valid'] === 'boolean'
  if (type === 'array') return Array.isArray(value)
  if (type === 'object') return isRecord(value)
  return typeof value === type
}

export function callFunction(
  call: string,
  args: Readonly<Record<string, unknown>>,
  ctx: ResolveContext,
): unknown {
  const catalogId = ctx.catalogId ?? ''
  const caller = ctx.caller ?? 'renderer'
  const strict = ctx.strictFunctions === true
  let reported = false
  const reportCtx: ResolveContext = {
    ...ctx,
    report: (error) => {
      reported = true
      ctx.report(error)
    },
  }
  const spec = ctx.functionSpec?.(catalogId, call)
  const deny = (code: string, message: string): undefined => {
    ctx.report(errorMessage(code, ctx.surfaceId, message))
    return undefined
  }

  if (call === '@index') {
    const match = /(?:^|\/)(0|[1-9]\d*)$/.exec(ctx.scope)
    if (match === null) {
      return deny(
        strict ? 'EXECUTION_ERROR' : 'FUNCTION_ERROR',
        '@index requires a template scope.',
      )
    }
    const offset = args['offset']
    if (offset !== undefined && (typeof offset !== 'number' || !Number.isFinite(offset))) {
      return deny(strict ? 'EXECUTION_ERROR' : 'FUNCTION_ERROR', '@index offset must be a number.')
    }
    return Number(match[1]) + (offset ?? 0)
  }

  if (strict) {
    const allowed = spec?.allowedCallers ?? 'rendererOnly'
    if (caller === 'renderer' && allowed === 'agentOnly') {
      return deny(
        'EXPRESSION_ERROR',
        `Function "${call}" is agentOnly and cannot be bound to renderer UI.`,
      )
    }
    if (caller === 'agent' && (spec === undefined || allowed === 'rendererOnly')) {
      return deny(
        'INVALID_FUNCTION_CALL',
        `Function "${call}" cannot be called by an agent in catalog "${catalogId}".`,
      )
    }
    if (spec?.requiresUserActivation === true && ctx.userActivation !== true) {
      return deny('EXPRESSION_ERROR', `Function "${call}" requires an active user gesture.`)
    }
  }

  const coerced: Record<string, unknown> = { ...args }
  if (strict) {
    for (const [name, kind] of Object.entries(spec?.argTypes ?? {})) {
      if (!Object.hasOwn(coerced, name)) continue
      const value = coerced[name]
      coerced[name] = coerceDynamic(kind, value)
    }
  }

  const argumentError = spec?.validateArgs?.(coerced)
  if (argumentError !== undefined) {
    return deny(
      strict
        ? caller === 'agent'
          ? 'INVALID_FUNCTION_CALL'
          : 'EXPRESSION_ERROR'
        : 'FUNCTION_ERROR',
      argumentError,
    )
  }

  let result: unknown
  let local = false
  if (spec?.handler !== undefined) {
    result = spec.handler(coerced)
    local = true
  } else if (
    BASIC_FUNCTIONS.includes(call) &&
    (!strict || ctx.isLocalFunction?.(catalogId, call) === true)
  ) {
    result = callBasicFunction(call, coerced, reportCtx)
    local = true
    if (strict && VALIDATION_FUNCTIONS.has(call) && typeof result === 'boolean') {
      result = result ? { valid: true } : { valid: false, severity: 'error' }
    }
  } else if (strict && call.startsWith('@')) {
    return deny('EXPRESSION_ERROR', `Unknown system function "${call}".`)
  } else if (strict && ctx.remoteCall !== undefined && ctx.catalogId !== undefined) {
    return ctx.remoteCall({
      surfaceId: ctx.surfaceId,
      scope: ctx.scope,
      catalogId,
      call,
      args: coerced,
      caller,
      userActivation: ctx.userActivation === true,
    })
  } else {
    return deny(
      strict
        ? caller === 'agent'
          ? 'INVALID_FUNCTION_CALL'
          : 'UNKNOWN_FUNCTION'
        : 'UNKNOWN_FUNCTION',
      `Unknown function "${call}".`,
    )
  }

  if (local && strict && !reported && !matchesReturnType(spec?.returnType, result)) {
    return deny(
      caller === 'agent' ? 'INVALID_FUNCTION_CALL' : 'EXECUTION_ERROR',
      `Function "${call}" returned a value that does not match its catalog returnType.`,
    )
  }
  return result
}

function callBasicFunction(
  call: string,
  args: Readonly<Record<string, unknown>>,
  ctx: ResolveContext,
): unknown {
  // FUNCTION_ERROR, not VALIDATION_FAILED: the fault is found while resolving, and
  // VALIDATION_FAILED needs a pointer into a message the agent sent, which an arg is not.
  const invalid = (message: string): void =>
    ctx.report(errorMessage('FUNCTION_ERROR', ctx.surfaceId, message))

  switch (call) {
    case 'required': {
      const v = args['value']
      return !(v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0))
    }
    case 'regex': {
      const { value, pattern } = args
      if (typeof pattern !== 'string' || !isSafeRegexPattern(pattern)) {
        invalid(
          'Regex pattern refused: missing, too long, a backreference, a nested quantifier, more than 2 non-exact quantifiers, or a repeat count above 99.',
        )
        return false
      }
      if (typeof value !== 'string') return false
      if (value.length > MAX_REGEX_INPUT) {
        invalid(`Regex input exceeds ${MAX_REGEX_INPUT} characters.`)
        return false
      }
      try {
        return new RegExp(pattern, 'u').test(value)
      } catch {
        invalid('Regex pattern is invalid.')
        return false
      }
    }
    case 'length': {
      const { value } = args
      const min = toNumber(args['min'])
      const max = toNumber(args['max'])
      const length =
        typeof value === 'string' || (ctx.strictFunctions === true && Array.isArray(value))
          ? value.length
          : undefined
      if (length === undefined || (min === undefined && max === undefined)) return false
      return (min === undefined || length >= min) && (max === undefined || length <= max)
    }
    case 'numeric': {
      const value = args['value']
      if (typeof value !== 'number' || !Number.isFinite(value)) return false
      const min = toNumber(args['min'])
      const max = toNumber(args['max'])
      return (min === undefined || value >= min) && (max === undefined || value <= max)
    }
    case 'email': {
      const value = args['value']
      return typeof value === 'string' && value.length <= 254 && EMAIL.test(value)
    }
    case 'and': {
      const values = args['values']
      return Array.isArray(values) && values.length > 0 && values.every(bool)
    }
    case 'or': {
      const values = args['values']
      return Array.isArray(values) && values.some(bool)
    }
    case 'not':
      return args['value'] !== true
    case 'formatString': {
      const value = args['value']
      if (typeof value !== 'string') return ''
      let failed = false
      const result = formatString(value, {
        ...ctx,
        report: (error) => {
          failed = true
          ctx.report(error)
        },
      })
      return failed ? undefined : result
    }
    case 'formatNumber':
      return formatNumeric(args, ctx, false)
    case 'formatCurrency':
      return formatNumeric(args, ctx, true)
    case 'formatDate': {
      const format = args['format']
      return formatDate(args['value'], typeof format === 'string' ? format : 'yyyy-MM-dd', ctx)
    }
    case 'pluralize': {
      const other = args['other']
      if (typeof other !== 'string') {
        invalid('pluralize requires an "other" form.')
        return ''
      }
      const n = toNumber(args['value'])
      if (n === undefined) return other
      let category = 'other'
      try {
        category = new Intl.PluralRules(localeOf(ctx)).select(n)
      } catch {
        // An unknown locale falls back to the `other` form.
      }
      const form = category === 'other' ? undefined : args[category]
      return typeof form === 'string' ? form : other
    }
    case 'openUrl': {
      const url = args['url']
      // An unescaped `${` is an interpolation the agent meant to resolve (the spec's own example
      // passes "${/url}" as a plain string); opening it literally would follow the wrong URL.
      if (typeof url === 'string' && /(^|[^\\])\$\{/.test(url)) {
        invalid('openUrl refused a URL holding an unresolved "${"; pass a {path} binding instead.')
      } else if (typeof url === 'string' && isSafeUrl(url)) ctx.openUrl(url)
      else invalid('openUrl refused a missing or unsafe URL.')
      return undefined
    }
    default:
      ctx.report(errorMessage('UNKNOWN_FUNCTION', ctx.surfaceId, `Unknown function "${call}".`))
      return undefined
  }
}

const IDENT_START = /[\p{XID_Start}_]/u
const IDENT_CONTINUE = /[\p{XID_Continue}]/u

export function templateFunctionNames(template: string): string[] {
  const names: string[] = []
  const expression = (start: number): number => {
    let index = start
    let braces = 1
    let quote = ''
    while (index < template.length) {
      const char = template[index]!
      if (quote !== '') {
        if (char === '\\') index += 2
        else {
          if (char === quote) quote = ''
          index++
        }
        continue
      }
      if (char === "'" || char === '"') {
        quote = char
        index++
        continue
      }
      if (char === '\\') {
        index += 2
        continue
      }
      if (char === '$' && template[index + 1] === '{') {
        braces++
        index += 2
        continue
      }
      if (char === '{') {
        braces++
        index++
        continue
      }
      if (char === '}') {
        braces--
        index++
        if (braces === 0) return index
        continue
      }
      const system = char === '@' && IDENT_START.test(template[index + 1] ?? '')
      if (IDENT_START.test(char) || system) {
        let end = index + (system ? 2 : 1)
        while (IDENT_CONTINUE.test(template[end] ?? '')) end++
        const name = template.slice(index, end)
        let next = end
        while (/\s/.test(template[next] ?? '')) next++
        if (template[next] === '(') names.push(name)
        index = end
        continue
      }
      index++
    }
    return index
  }
  let index = 0
  while (index < template.length) {
    if (template[index] === '\\') {
      index += 2
      continue
    }
    if (template[index] === '$' && template[index + 1] === '{') {
      index = expression(index + 2)
      continue
    }
    index++
  }
  for (const match of template.matchAll(/\$\{\s*([^\s(),{}]+)\s*\(/g)) {
    const name = match[1]
    if (name !== undefined && !names.includes(name)) names.push(name)
  }
  return names
}

// ---- Dynamic values -----------------------------------------------------------------------

function resolveAt(value: unknown, ctx: ResolveContext, depth: number): unknown {
  const strict = ctx.strictFunctions === true
  const maximum = strict ? 100 : MAX_DEPTH
  if (strict && depth >= maximum) {
    ctx.report(errorMessage('EXECUTION_ERROR', ctx.surfaceId, 'Dynamic values nest too deeply.'))
    return undefined
  }
  if (isBinding(value) && isRecord(value)) {
    const path = value['path'] as string
    let resolved: unknown
    try {
      resolved = ctx.data.read(resolvePath(path, ctx.scope)).value
    } catch (e) {
      if (e instanceof A2uiPathError) {
        ctx.report(errorMessage('INVALID_PATH', ctx.surfaceId, e.message, path))
        return undefined
      }
      throw e
    }
    if (ctx.normalizeDataValue === undefined) return resolved
    try {
      const normalized = ctx.normalizeDataValue(resolved, ctx.catalogId)
      return resolveAt(normalized, ctx, depth + 1)
    } catch (error) {
      ctx.report(
        errorMessage(
          strict ? 'EXPRESSION_ERROR' : 'FUNCTION_ERROR',
          ctx.surfaceId,
          error instanceof Error ? error.message : 'Could not evaluate a data value.',
        ),
      )
      return undefined
    }
  }
  if (isFunctionCall(value) && isRecord(value)) {
    if (!strict && depth >= maximum) {
      ctx.report(errorMessage('FUNCTION_ERROR', ctx.surfaceId, 'Function calls nest too deeply.'))
      return undefined
    }
    const callCtx =
      typeof value['catalogId'] === 'string' ? { ...ctx, catalogId: value['catalogId'] } : ctx
    const raw = isRecord(value['args']) ? value['args'] : {}
    const args: Record<string, unknown> = {}
    // `and`/`or` take an array of dynamic values, so arrays resolve element-wise.
    for (const [k, v] of Object.entries(raw)) {
      args[k] = Array.isArray(v)
        ? v.map((x) => resolveAt(x, callCtx, depth + 1))
        : resolveAt(v, callCtx, depth + 1)
    }
    return callFunction(value['call'] as string, args, callCtx)
  }
  if (strict && Array.isArray(value)) {
    return value.map((item) => resolveAt(item, ctx, depth + 1))
  }
  if (strict && isRecord(value)) {
    const out = Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, resolveAt(child, ctx, depth + 1)]),
    )
    if (Reflect.get(value, A2UI_LITERAL) === true) {
      Object.defineProperty(out, A2UI_LITERAL, { value: true })
    }
    return out
  }
  return value
}

export function resolveDynamic(value: unknown, ctx: ResolveContext): unknown {
  return resolveAt(value, ctx, 0)
}

// ---- formatString -------------------------------------------------------------------------

type Parsed = { value: unknown; end: number }

/** next[i] = first index >= i holding one of `chars`, or the string length; built once, O(n). */
function nextIndex(s: string, chars: string): Int32Array {
  const next = new Int32Array(s.length + 1)
  next[s.length] = s.length
  for (let i = s.length - 1; i >= 0; i--) next[i] = chars.includes(s[i]!) ? i : next[i + 1]!
  return next
}
interface Scan {
  readonly open: Int32Array // next `}` or `(`
  readonly arg: Int32Array // next `,` or `)`
}

const isIdent = (c: string | undefined): boolean => c !== undefined && /[A-Za-z0-9_]/.test(c)
const skipWs = (s: string, i: number): number => {
  while (s[i] === ' ' || s[i] === '\t' || s[i] === '\n') i++
  return i
}

/** Parses the inside of `${…}` starting after the opener; `end` is past the closing brace. */
function parseInterpolation(
  s: string,
  start: number,
  ctx: ResolveContext,
  depth: number,
  scan: Scan,
): Parsed | null {
  if (depth > 8) return null
  let i = skipWs(s, start)
  const j = scan.open[i]!
  if (j >= s.length) return null

  if (s[j] === '}') {
    const path = s.slice(i, j).trim()
    return { value: resolveDynamic({ path }, ctx), end: j + 1 }
  }

  const name = s.slice(i, j).trim()
  if (name === '' || ![...name].every(isIdent)) return null
  const args: Record<string, unknown> = {}
  i = j + 1
  for (;;) {
    i = skipWs(s, i)
    if (s[i] === ')') {
      i++
      break
    }
    let k = i
    while (isIdent(s[k])) k++
    if (k === i) return null
    const key = s.slice(i, k)
    k = skipWs(s, k)
    if (s[k] !== ':') return null
    k = skipWs(s, k + 1)
    const arg = parseArg(s, k, ctx, depth, scan)
    if (arg === null) return null
    args[key] = arg.value
    i = skipWs(s, arg.end)
    if (s[i] === ',') i++
    else if (s[i] !== ')') return null
  }
  i = skipWs(s, i)
  if (s[i] !== '}') return null
  return { value: callFunction(name, args, ctx), end: i + 1 }
}

function parseArg(
  s: string,
  i: number,
  ctx: ResolveContext,
  depth: number,
  scan: Scan,
): Parsed | null {
  const ch = s[i]
  if (ch === '$' && s[i + 1] === '{') return parseInterpolation(s, i + 2, ctx, depth + 1, scan)
  if (ch === "'" || ch === '"') {
    let out = ''
    for (let j = i + 1; j < s.length; j++) {
      const c = s[j]!
      if (c === '\\' && j + 1 < s.length) {
        out += s[j + 1]
        j++
      } else if (c === ch) return { value: out, end: j + 1 }
      else out += c
    }
    return null
  }
  const j = scan.arg[i]!
  if (j >= s.length) return null
  const word = s.slice(i, j).trim()
  if (word === 'true') return { value: true, end: j }
  if (word === 'false') return { value: false, end: j }
  const n = Number(word)
  return word !== '' && Number.isFinite(n) ? { value: n, end: j } : null
}

function stringify(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'object') {
    try {
      return JSON.stringify(v)
    } catch {
      return ''
    }
  }
  return String(v)
}

/** Hand-written scanner: agent text never reaches eval, Function or a backtracking parser. */
export function formatString(template: string, ctx: ResolveContext): string {
  if (template.length > MAX_TEMPLATE) {
    ctx.report(
      errorMessage(
        'FUNCTION_ERROR',
        ctx.surfaceId,
        `formatString template exceeds ${MAX_TEMPLATE} characters.`,
      ),
    )
    return template
  }
  const scan: Scan = { open: nextIndex(template, '}('), arg: nextIndex(template, ',)') }
  let out = ''
  let i = 0
  while (i < template.length) {
    if (template[i] === '\\' && template[i + 1] === '$' && template[i + 2] === '{') {
      out += '${'
      i += 3
    } else if (template[i] === '$' && template[i + 1] === '{') {
      const parsed = parseInterpolation(template, i + 2, ctx, 0, scan)
      if (parsed === null) {
        out += '${'
        i += 2
      } else {
        out += stringify(parsed.value)
        i = parsed.end
      }
    } else {
      out += template[i]
      i++
    }
  }
  return out
}
