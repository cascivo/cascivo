import type { Endpoint, StandardIssue, StandardSchemaV1 } from './api.ts'

export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null

export class HttpError extends Error {
  status: number
  body: unknown
  constructor(status: number, body: unknown) {
    super(`HTTP ${status}`)
    this.name = 'HttpError'
    this.status = status
    this.body = body
  }
}

/** 409. `current` is the server's record now; the caller supplies it so it can be validated first. */
export class ConflictError<T = unknown> extends HttpError {
  current: T
  constructor(status: number, body: unknown, current: T) {
    super(status, body)
    this.name = 'ConflictError'
    this.current = current
  }
}

export class ValidationError extends HttpError {
  errors: Record<string, string>
  constructor(status: number, body: unknown) {
    super(status, body)
    this.name = 'ValidationError'
    this.errors = fieldErrors(body)
  }
}

/** A body that failed its Standard Schema. */
export class SchemaError extends Error {
  issues: readonly StandardIssue[]
  constructor(issues: readonly StandardIssue[]) {
    super(issues[0]?.message ?? 'invalid')
    this.name = 'SchemaError'
    this.issues = issues
  }
}

/**
 * `{ errors: { field: msg | [msg | { key }] } }` -> `{ field: text }`: the `cascivo-server` form
 * shape and the room's 422 shape (first message wins, `{ key }` yields its i18n key). `""` is the
 * form-level slot.
 */
export function fieldErrors(body: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  const errs = isObj(body) ? body.errors : undefined
  if (isObj(errs))
    for (const [k, v] of Object.entries(errs)) {
      const m = Array.isArray(v) ? v[0] : v
      const text = isObj(m) ? m.key : m
      if (typeof text === 'string') out[k] = text
    }
  return out
}

export const httpError = (status: number, body: unknown): HttpError =>
  status === 409
    ? new ConflictError(status, body, isObj(body) ? body.current : undefined)
    : status === 422
      ? new ValidationError(status, body)
      : new HttpError(status, body)

/** Validates `v` with a Standard Schema; a failure throws {@link SchemaError}, never casts. */
export async function parse<O>(schema: StandardSchemaV1<O>, v: unknown): Promise<O> {
  const r = await schema['~standard'].validate(v)
  if (r.issues) throw new SchemaError(r.issues)
  return r.value
}

export type Ep<O = unknown> = Endpoint<unknown, O>

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export function endpoint<I, O>(spec: {
  method: Method
  path: string
  output: StandardSchemaV1<O>
}): Endpoint<I, O>
export function endpoint<I = void>(spec: {
  method: Method
  path: string
  output?: undefined
}): Endpoint<I, unknown>
export function endpoint(spec: {
  method: Method
  path: string
  output?: StandardSchemaV1<unknown> | undefined
}): Endpoint<unknown, unknown> {
  const { method, path, output } = spec
  // No schema, no claim: the body stays `unknown` (the second overload's `O`).
  return { method, path, output, read: output ? (b) => parse(output, b) : async (b) => b }
}

/**
 * Where an endpoint's `input` goes (see {@link Endpoint} TSDoc in api.ts): `/:name` segments take
 * `input[name]`; what is left is the query string for GET/DELETE and the JSON body otherwise.
 */
export function build(ep: Ep, input: unknown): { url: string; body: string | undefined } {
  const rest: Record<string, unknown> = isObj(input) ? { ...input } : {}
  let url = ep.path.replace(/\/:(\w+)/g, (_, k: string) => {
    const v = isObj(input) ? rest[k] : input
    if (v == null) throw new TypeError(`livo: missing :${k} for ${ep.path}`)
    delete rest[k]
    return `/${encodeURIComponent(String(v))}`
  })
  // A primitive that fills no `:param` would give every value the same cache key.
  if (input != null && !isObj(input) && url === ep.path)
    throw new TypeError(`livo: primitive input needs a :param in ${ep.path}`)
  let body: string | undefined
  if (Object.keys(rest).length)
    if (ep.method === 'GET' || ep.method === 'DELETE') {
      const qs = new URLSearchParams()
      for (const [k, v] of Object.entries(rest))
        for (const x of [v].flat()) if (x != null) qs.append(k, String(x))
      url += (url.includes('?') ? '&' : '?') + qs
    } else body = JSON.stringify(rest)
  return { url, body }
}

/**
 * Calls `ep` and returns its parsed output. With `ep.output` the body goes through the schema
 * (a failure is a {@link SchemaError}); without one the endpoint's `O` is `unknown`.
 */
export async function fetchOutput<O>(ep: Ep<O>, input: unknown, signal?: AbortSignal): Promise<O> {
  const { url, body } = build(ep, input)
  const res = await fetch(url, {
    method: ep.method,
    ...(signal && { signal }),
    ...(body !== undefined && { body, headers: { 'content-type': 'application/json' } }),
  })
  const text = await res.text()
  let json: unknown
  try {
    json = text ? JSON.parse(text) : undefined
  } catch {
    json = text
  }
  if (!res.ok) throw httpError(res.status, json)
  return ep.read(json)
}
