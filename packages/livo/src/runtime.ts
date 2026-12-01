/**
 * livo runtime: Solid's engine behind a `.value` facade (the spike's Engine B). Control-flow
 * components are Solid's own, so their ownership and disposal semantics are the tested ones.
 */
import {
  batch,
  createMemo,
  createSignal,
  ErrorBoundary as SolidErrorBoundary,
  For as SolidFor,
  Match as SolidMatch,
  onCleanup as solidOnCleanup,
  onMount,
  Show as SolidShow,
  Switch,
  untrack,
  type JSX,
} from 'solid-js'
import { render as solidRender } from 'solid-js/web'
import type * as api from './api.ts'
import type { Derived, PreactSignal, State } from './api.ts'

export { batch, onMount, Switch, untrack }

// Solid's own components, declared with the frozen signatures of api.ts: conformance.ts checks
// them for exact equality, which Solid's wider overloads and generics would not satisfy.
export const Show: typeof api.Show = SolidShow
export const For: typeof api.For = SolidFor
export const Match: typeof api.Match = SolidMatch
export const ErrorBoundary: typeof api.ErrorBoundary = SolidErrorBoundary
export const onCleanup: typeof api.onCleanup = solidOnCleanup

export function signal<T>(initial: T): State<T> {
  const [get, set] = createSignal(initial)
  return {
    get value() {
      return get()
    },
    set value(v: T) {
      // The updater form would call a function-typed value instead of storing it.
      set(() => v)
    },
    peek: () => untrack(get),
  }
}

export function computed<T>(fn: () => T): Derived<T> {
  const m = createMemo(fn)
  return {
    get value() {
      return m()
    },
    peek: () => untrack(m),
  }
}

export function render(app: () => JSX.Element, el: Element): () => void {
  return solidRender(app, el)
}

/**
 * Read a Preact signal (`@cascivo/core`) inside livo. Preact's `subscribe` fires once
 * synchronously and set() dedupes equal values; the subscription ends with the owner.
 */
export function shared<T>(s: PreactSignal<T>): Derived<T> {
  const [get, set] = createSignal(s.peek())
  onCleanup(s.subscribe((v) => set(() => v)))
  return {
    get value() {
      return get()
    },
    peek: () => untrack(get),
  }
}
