/** livo facade over Engine A: @preact/signals-core + the owner tree in ./core.ts. */
import type { JSX } from 'solid-js'
import {
  batch,
  catchError,
  computed as preactComputed,
  createContext as coreCreateContext,
  effect as renderEffect,
  mapArray,
  memo,
  onCleanup,
  signal as preactSignal,
  untrack,
  useContext as coreUseContext,
  type Context as CoreContext,
  type ReadonlySignal,
  type Signal,
} from './core.ts'
import { render as domRender } from './web.ts'

export { batch, onCleanup, untrack }

export interface Context<T> {
  Provider: (props: { value: T; children: JSX.Element }) => JSX.Element
}
export function createContext<T>(defaultValue: T): Context<T> {
  const ctx = coreCreateContext(defaultValue)
  return ctx as CoreContext<T> & Context<T>
}
export function useContext<T>(ctx: Context<T>): T {
  return coreUseContext(ctx as CoreContext<T> & Context<T>)
}
export const engine = 'a'

export interface State<T> {
  value: T
  peek(): T
}
export interface Derived<T> {
  readonly value: T
}

export function signal<T>(value: T): State<T> {
  return preactSignal(value)
}

export function computed<T>(fn: () => T): Derived<T> {
  return preactComputed(fn)
}

export function effect(fn: () => void): void {
  renderEffect<undefined>(() => {
    fn()
    return undefined
  })
}

/** Share a signal owned outside livo (`@cascivo/core`, a React island). Same graph: identity. */
export function shared<T>(sig: Signal<T>): State<T> {
  return sig
}

export type { ReadonlySignal }
export type { JSX }

export function render(code: () => JSX.Element, el: Element): () => void {
  return domRender(code, el)
}

export function For<T>(props: {
  each: readonly T[] | null | undefined | false
  children: (item: T, index: () => number) => JSX.Element
}): JSX.Element {
  const mapped = mapArray(() => props.each, props.children)
  return memo(() => mapped()) as unknown as JSX.Element
}

export function Show<T>(props: {
  when: T | null | undefined | false
  fallback?: JSX.Element
  children: JSX.Element
}): JSX.Element {
  const cond = memo(() => !!props.when)
  return memo(() => (cond() ? props.children : props.fallback)) as unknown as JSX.Element
}

export function ErrorBoundary(props: {
  fallback: (err: unknown, reset: () => void) => JSX.Element
  children: JSX.Element
}): JSX.Element {
  // The error latches in a plain variable; `tick` only asks the memo to re-run. A signal write
  // would not do: an error thrown while the memo evaluates cannot write a signal it depends on.
  let failed: { err: unknown } | null = null
  const tick = preactSignal(0)
  let inEval = false
  const reset = (): void => {
    failed = null
    tick.value++
  }
  return memo(() => {
    void tick.value
    if (!failed) {
      inEval = true
      const out = catchError(
        () => props.children,
        (err) => {
          failed = { err }
          if (!inEval) tick.value++
        },
      )
      inEval = false
      if (!failed) return out
    }
    const f: { err: unknown } = failed
    return untrack(() => props.fallback(f.err, reset))
  }) as unknown as JSX.Element
}
