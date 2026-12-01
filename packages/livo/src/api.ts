import type { FIELD_ERROR } from './field-error.ts'
/**
 * livo frozen API (docs/proposals/rich-client/mvp/PLAN.md §2). Types only; workstreams implement
 * against these and may not change a signature without an Opus review.
 *
 * - §2 change (W1, needs Opus approval): `Link` props widened to
 *   `Omit<JSX.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to; replace? }` so `class`, `aria-current`,
 *   `target` etc. pass through to the `<a>`.
 *
 * Deviations from §2 as written (minimum needed to type-check):
 * - `JSX` is Solid's namespace; W1's `jsx.d.ts` (`jsxImportSource` "@cascivo/livo") re-exports the same types minus `className`/`htmlFor`.
 * - `PreactSignal<T>` is a structural stand-in (value, peek, subscribe): `@preact/signals-core` is not a dep.
 * - `query` is overloaded: Endpoint -> Query<O>, and a `ResourceList<T>` (`res.list`) -> Query<T[]>.
 * - `endpoint`'s `I` is phantom (carried on an optional `__input` field) so inference keeps it.
 * - `Query`/`Mutation`/`Form` fields are reactive getters backed by signals: tracked inside JSX, computed and
 *   effects; never destructure them.
 * - `Resource.write` needs a concrete record shape: `T` must carry no constraint, `version` is a number.
 * - `HttpError`/`ConflictError`/`ValidationError` are `declare class` shapes (no implementation here).
 * - W2 (approved): `query(ep: Endpoint<void, O>)` overload with no input thunk (W0 review (b)); `ConflictError` is
 *   constructed `(status, body, current)` so `current` is validated by the caller, never cast from the body;
 *   `Endpoint` TSDoc now fixes how `input` maps to `:params`, query string and body (W0 review (a)).
 * - Opus (merge W1-W4): `StandardIssue.path` widened to
 *   `ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined`, the spec's own shape, so
 *   zod 4 schemas satisfy `StandardSchemaV1` under exactOptionalPropertyTypes.
 * - Opus (merge W1-W4): an endpoint with no `output` is `Endpoint<I, unknown>` (second `endpoint`
 *   overload); with one, `output` is required. `Endpoint.read` carries the parse, so an `Endpoint<I, O>`
 *   cannot be written as a literal that skips validation. CLAUDE.md: never `as` a payload you did not
 *   produce; callers of a plain endpoint parse the `unknown` result themselves.
 * - `Input<S>`/`Output<S>` are derived from `StandardSchemaV1`'s `types` field.
 */
import type { Component, JSX } from 'solid-js'

// --- Standard Schema V1 (vendored shape, standardschema.dev) ---------------------------------

export interface StandardIssue {
  readonly message: string
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined
}
export type StandardResult<Output> =
  | { readonly value: Output; readonly issues?: undefined }
  | { readonly issues: ReadonlyArray<StandardIssue> }
export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly '~standard': {
    readonly version: 1
    readonly vendor: string
    readonly validate: (value: unknown) => StandardResult<Output> | Promise<StandardResult<Output>>
    readonly types?: { readonly input: Input; readonly output: Output } | undefined
  }
}
export type Input<S extends StandardSchemaV1> = NonNullable<S['~standard']['types']>['input']
export type Output<S extends StandardSchemaV1> = NonNullable<S['~standard']['types']>['output']

// --- Path params (copied from packages/app/src/path.ts) --------------------------------------

type Segments<P extends string> = P extends `${infer Head}/${infer Tail}`
  ? Head | Segments<Tail>
  : P
type ParamName<S extends string> = S extends `:${infer Name}` ? Name : S extends '*' ? '*' : never
export type PathParams<P extends string> = { [K in ParamName<Segments<P>>]: string }

// --- Runtime ----------------------------------------------------------------------------------

export interface State<T> {
  value: T
  peek(): T
}
export interface Derived<T> {
  readonly value: T
  peek(): T
}
export interface PreactSignal<T> {
  value: T
  peek(): T
  subscribe(fn: (value: T) => void): () => void
}

export declare function signal<T>(v: T): State<T>
export declare function computed<T>(fn: () => T): Derived<T>
export declare function batch<T>(fn: () => T): T
export declare function untrack<T>(fn: () => T): T
export declare function onMount(fn: () => void): void
export declare function onCleanup(fn: () => void): void
export declare function render(app: () => JSX.Element, el: Element): () => void
export declare function shared<T>(s: PreactSignal<T>): Derived<T>

export declare function Show<T>(props: {
  when: T | null | undefined | false
  keyed?: false
  fallback?: JSX.Element
  children: JSX.Element | ((item: () => NonNullable<T>) => JSX.Element)
}): JSX.Element
export declare function For<T>(props: {
  each: readonly T[] | undefined | null | false
  fallback?: JSX.Element
  children: (item: T, index: () => number) => JSX.Element
}): JSX.Element
export declare const Switch: Component<{ fallback?: JSX.Element; children: JSX.Element }>
export declare function Match<T>(props: {
  when: T | null | undefined | false
  keyed?: false
  children: JSX.Element | ((item: () => NonNullable<T>) => JSX.Element)
}): JSX.Element
export declare const ErrorBoundary: Component<{
  fallback: JSX.Element | ((err: unknown, reset: () => void) => JSX.Element)
  children: JSX.Element
}>

// --- Router -----------------------------------------------------------------------------------

export interface Route {
  readonly path: string
  readonly component: Component<{ params: Record<string, string> }>
}
export interface Router {
  readonly routes: readonly Route[]
  readonly base: string
}
export declare function route<P extends string>(
  path: P,
  opts: { component: (p: { params: PathParams<P> }) => JSX.Element },
): Route
export declare function createRouter(
  routes: Route[],
  opts?: { base?: string; notFound?: Component },
): Router
export declare function Router(props: { router: Router }): JSX.Element
export declare const Outlet: Component
export declare function Link(
  props: Omit<JSX.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
    to: string
    replace?: boolean
  },
): JSX.Element
export declare function navigate(to: string, opts?: { replace?: boolean }): void
export declare const location: Derived<{ path: string; search: URLSearchParams }>

// --- Data -------------------------------------------------------------------------------------

export declare class HttpError extends Error {
  status: number
  body: unknown
  constructor(status: number, body: unknown)
}
export declare class ConflictError<T = unknown> extends HttpError {
  current: T
  constructor(status: number, body: unknown, current: T)
}
export declare class ValidationError extends HttpError {
  errors: Record<string, string>
}

/**
 * A typed HTTP endpoint. How a call's `input` becomes a request:
 * 1. each `/:name` path segment takes `input[name]` (URI-encoded); a primitive `input` fills the
 *    `:param` itself. A missing value throws `TypeError`.
 * 2. the remaining keys are the query string for `GET`/`DELETE` (arrays repeat the key, `null` and
 *    `undefined` are skipped, values are `String()`-ed) and a JSON body for `POST`/`PUT`/`PATCH`.
 * 3. no remaining keys: no query string, no body.
 *
 * `output` parses the response through Standard Schema (a failure rejects with `SchemaError`).
 * Without `output` the result is `unknown`: the body is data you did not produce, so parse it
 * before use (`schema.parse(await m.run(x))`) or give the endpoint an `output`.
 */
export interface Endpoint<I, O> {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  readonly path: string
  readonly output?: StandardSchemaV1<O> | undefined
  readonly __input?: I
  /** Turns a response body into `O`: the `output` schema, or the identity when `O` is `unknown`. */
  readonly read: (body: unknown) => Promise<O>
}
/** A typed endpoint: `O` is what `output` validates. Name both: `endpoint<{ id: string }, Ticket>`. */
export declare function endpoint<I, O>(spec: {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string
  output: StandardSchemaV1<O>
}): Endpoint<I, O>
/** An endpoint without `output`: its result is `unknown`, never an unvalidated `O`. */
export declare function endpoint<I = void>(spec: {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string
  output?: undefined
}): Endpoint<I, unknown>

export interface Query<O> {
  readonly data: O | undefined
  readonly error: unknown
  readonly status: 'pending' | 'success' | 'error'
  refetch(): Promise<void>
}
export interface Mutation<I, O> {
  run(input: I): Promise<O>
  readonly pending: boolean
  readonly error: unknown
  reset(): void
}
export interface Cache {
  update<I, O>(ep: Endpoint<I, O>, input: I, fn: (old: O) => O): void
}

export declare function query<O>(ep: Endpoint<void, O>): Query<O>
export declare function query<I, O>(ep: Endpoint<I, O>, input: () => I): Query<O>
export declare function query<T>(list: ResourceList<T>): Query<T[]>
export declare function mutation<I, O>(
  ep: Endpoint<I, O>,
  opts?: {
    optimistic?: (cache: Cache, input: I) => void
    invalidates?: Endpoint<unknown, unknown>[]
  },
): Mutation<I, O>

// --- Live (room client; protocol = crates/cascivo-worker/src/room) -----------------------------

export interface ResourceList<T> {
  readonly __resource: Resource<T>
}
export interface Resource<T> {
  readonly name: string
  readonly list: ResourceList<T>
  write(record: T, opts: { version: number }): Promise<T>
}
export declare function resource<T>(
  name: string,
  spec: { url: string; schema: StandardSchemaV1<T> },
): Resource<T>

// --- Form -------------------------------------------------------------------------------------

export interface FieldInput {
  name: string
  id: string
  value: string | number
  checked?: boolean
  onInput: (e: Event) => void
  onBlur: (e?: Event) => void
  'aria-invalid': boolean
  'aria-describedby': string | undefined
  /**
   * The field's current error, under a symbol key so a native spread (`<input {...input} />`) emits
   * nothing for it. `Input`, `Textarea`, `Checkbox` and `Select` read it, so a spread alone renders
   * the error; their explicit `error` prop wins.
   */
  readonly [FIELD_ERROR]?: string | undefined
}
export interface Field<V = unknown> {
  readonly value: V
  readonly error: string | undefined
  readonly touched: boolean
  readonly input: FieldInput
}
export interface Form<S extends StandardSchemaV1> {
  field<K extends keyof Input<S> & string>(name: K): Field<Input<S>[K]>
  validate(names?: (keyof Input<S>)[]): boolean
  submit(e?: Event): Promise<void>
  readonly submitting: boolean
  /** True once `onSubmit` has resolved; stays false after a failed validation, a 422 or a rejection. */
  readonly submitted: boolean
  readonly errors: Record<string, string>
  readonly dirty: boolean
  reset(): void
  setServerErrors(body422: unknown): void
}
export declare function form<S extends StandardSchemaV1>(opts: {
  schema: S
  initial: Input<S>
  onSubmit: (v: Output<S>) => Promise<void>
}): Form<S>
