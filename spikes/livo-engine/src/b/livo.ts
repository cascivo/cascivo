/** livo facade over Engine B: Solid's runtime, with `fromSignal` for signals owned outside. */
import type { Signal } from '@preact/signals-core'
import {
  batch,
  createContext as solidCreateContext,
  createMemo,
  createRenderEffect,
  createSignal,
  ErrorBoundary as SolidErrorBoundary,
  For as SolidFor,
  onCleanup,
  Show as SolidShow,
  untrack,
  useContext as solidUseContext,
  type JSX,
} from 'solid-js'
import { render as solidRender } from 'solid-js/web'
import { fromSignal } from '../../../../packages/solid/src/signals.ts'

export { batch, onCleanup, untrack }
export type { JSX }
export const engine = 'b'

export interface State<T> {
  value: T
  peek(): T
}
export interface Derived<T> {
  readonly value: T
}

export function signal<T>(value: T): State<T> {
  const [get, set] = createSignal(value)
  return {
    get value() {
      return get()
    },
    set value(v: T) {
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
  }
}

export function effect(fn: () => void): void {
  createRenderEffect(fn)
}

/**
 * Share a Preact signal owned outside livo. Two graphs: reads go through the `fromSignal`
 * subscription bridge, writes go straight to the Preact signal.
 */
export function shared<T>(sig: Signal<T>): State<T> {
  const read = fromSignal(sig)
  return {
    get value() {
      return read()
    },
    set value(v: T) {
      sig.value = v
    },
    peek: () => sig.peek(),
  }
}

export interface Context<T> {
  Provider: (props: { value: T; children: JSX.Element }) => JSX.Element
}
export function createContext<T>(defaultValue: T): Context<T> {
  return solidCreateContext<T>(defaultValue)
}
export function useContext<T>(ctx: Context<T>): T {
  return solidUseContext(ctx as Parameters<typeof solidUseContext<T>>[0])
}

export function render(code: () => JSX.Element, el: Element): () => void {
  return solidRender(code, el)
}

export function For<T>(props: {
  each: readonly T[] | null | undefined | false
  children: (item: T, index: () => number) => JSX.Element
}): JSX.Element {
  return SolidFor(props)
}

export function Show<T>(props: {
  when: T | null | undefined | false
  fallback?: JSX.Element
  children: JSX.Element
}): JSX.Element {
  return SolidShow(props)
}

export function ErrorBoundary(props: {
  fallback: (err: unknown, reset: () => void) => JSX.Element
  children: JSX.Element
}): JSX.Element {
  return SolidErrorBoundary(props)
}
