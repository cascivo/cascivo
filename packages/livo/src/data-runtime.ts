/**
 * The tuple-style primitives the data layer (query, mutation, cache, live, form) was written
 * against, rebuilt on W1's `runtime.ts` so the package reaches `solid-js` through one module.
 */
import { batch, computed, onCleanup, signal, untrack } from './runtime.ts'

export { batch, onCleanup, untrack }

export type Accessor<T> = () => T
// Method syntax makes the parameter bivariant, as Solid's generic Setter is: `Entry<O>` stays
// assignable to `Entry<unknown>` in the type-erased cache map.
export type Setter<T> = { set(next: T | ((prev: T) => T)): void }['set']

export function createSignal<T>(): [Accessor<T | undefined>, Setter<T | undefined>]
export function createSignal<T>(initial: T): [Accessor<T>, Setter<T>]
export function createSignal<T>(initial?: T): [Accessor<T | undefined>, Setter<T | undefined>] {
  const s = signal<T | undefined>(initial)
  const set: Setter<T | undefined> = (next) => {
    // Solid's setter contract: a function is an updater, so a function value is stored via `() => fn`.
    s.value = isUpdater(next) ? next(s.peek()) : next
  }
  return [() => s.value, set]
}

function isUpdater<T>(x: T | ((prev: T) => T)): x is (prev: T) => T {
  return typeof x === 'function'
}

/** An eager computation that re-runs when what it reads changes; `onCleanup` inside it runs first. */
export function createComputed(fn: () => void): void {
  // `computed` is Solid's createMemo, which evaluates eagerly under the current owner.
  const c = computed(fn)
  c.peek()
}

// Component-authoring helpers the public facade has no counterpart for (the ui components use
// them). Re-exported here so `runtime.ts` and this file stay the only modules that import solid-js.
export { createEffect, createUniqueId, splitProps } from 'solid-js'
