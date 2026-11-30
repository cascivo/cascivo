/**
 * Engine A reactive core ("rxcore" for dom-expressions' client runtime), built on
 * @preact/signals-core. signals-core has effect disposal but no ownership, so this file adds
 * the owner tree: every effect, memo and root is an Owner; re-running or disposing an owner
 * first disposes the owners it created and runs its onCleanup callbacks.
 */
import {
  batch,
  computed,
  effect as preactEffect,
  signal,
  untracked,
  type ReadonlySignal,
  type Signal,
} from '@preact/signals-core'

export { batch, computed, signal, type ReadonlySignal, type Signal }

type ErrorHandler = (err: unknown) => void

export interface Owner {
  parent: Owner | null
  /** Owners created while this one ran; disposed before it re-runs or when it is disposed. */
  owned: Owner[] | null
  cleanups: (() => void)[] | null
  context: Map<symbol, unknown> | null
  handler: ErrorHandler | null
  /** Stops the underlying signals-core effect, if any. */
  stop: (() => void) | null
  disposed: boolean
}

let Owner: Owner | null = null

/** dom-expressions reads hydration state from here; this spike is client-only. */
export const sharedConfig: Record<string, unknown> & { context: unknown } = { context: null }

function createOwner(parent: Owner | null, attach: boolean): Owner {
  const o: Owner = {
    parent,
    owned: null,
    cleanups: null,
    context: null,
    handler: null,
    stop: null,
    disposed: false,
  }
  if (attach && parent) (parent.owned ??= []).push(o)
  return o
}

/** Dispose the children and run the cleanups of one run, keeping the owner itself alive. */
function cleanNode(o: Owner): void {
  if (o.owned) {
    const owned = o.owned
    o.owned = null
    for (let i = owned.length - 1; i >= 0; i--) disposeOwner(owned[i]!)
  }
  if (o.cleanups) {
    const cleanups = o.cleanups
    o.cleanups = null
    // A cleanup must not subscribe the effect that happens to be re-running.
    untracked(() => {
      for (let i = cleanups.length - 1; i >= 0; i--) cleanups[i]!()
    })
  }
}

function disposeOwner(o: Owner): void {
  if (o.disposed) return
  o.disposed = true
  o.stop?.()
  o.stop = null
  cleanNode(o)
}

function runWith<T>(o: Owner | null, fn: () => T): T {
  const prev = Owner
  Owner = o
  try {
    return fn()
  } finally {
    Owner = prev
  }
}

export function handleError(err: unknown, from: Owner | null = Owner): void {
  for (let o = from; o; o = o.parent) {
    if (o.handler) {
      const h = o.handler
      // The handler belongs to the boundary's parent scope, not the failing computation.
      runWith(o.parent, () => h(err))
      return
    }
  }
  throw err
}

export function getOwner(): Owner | null {
  return Owner
}

export function runWithOwner<T>(o: Owner | null, fn: () => T): T | undefined {
  try {
    return runWith(o, fn)
  } catch (err) {
    handleError(err, o)
    return undefined
  }
}

/** A detached scope: its parent provides context and error handling, never disposal. */
export function root<T>(fn: (dispose: () => void) => T, detachedOwner?: Owner | null): T {
  const o = createOwner(detachedOwner === undefined ? Owner : detachedOwner, false)
  return runWith(o, () => untracked(() => fn(() => disposeOwner(o))))
}

export function onCleanup(fn: () => void): void {
  if (Owner) (Owner.cleanups ??= []).push(fn)
}

/** Render effect: runs now, re-runs on change, owns what it creates. `fn` gets the last value. */
export function effect<T>(fn: (prev: T) => T, init?: T): void {
  const o = createOwner(Owner, true)
  let value = init as T
  let first = true
  o.stop = preactEffect(() => {
    if (!first) cleanNode(o)
    first = false
    const prev = Owner
    Owner = o
    try {
      value = fn(value)
    } catch (err) {
      Owner = prev
      handleError(err, o)
    } finally {
      Owner = prev
    }
  })
}

/**
 * Owned, lazy, glitch-free derivation (a signals-core computed). Each recompute disposes what
 * the previous one created, so a memo can own a <Show> branch. Writes made inside it go through
 * `untracked` (signals-core forbids side effects in a computed; the For index signal needs one).
 */
export function memo<T>(fn: (prev: T | undefined) => T, equal?: boolean): () => T {
  const o = createOwner(Owner, true)
  let last: T | undefined
  let first = true
  const c = computed(() => {
    if (!first) cleanNode(o)
    first = false
    const prev = Owner
    Owner = o
    try {
      return (last = fn(last))
    } catch (err) {
      Owner = prev
      handleError(err, o)
      return last as T
    } finally {
      Owner = prev
    }
  })
  // `equal === false` would mean "always notify"; signals-core always dedupes by identity,
  // which is what every caller in dom-expressions and this spike wants.
  void equal
  o.stop = () => {
    last = undefined
  }
  return () => c.value
}

export function untrack<T>(fn: () => T): T {
  return untracked(fn)
}

export function createComponent<P>(Comp: (props: P) => unknown, props: P): unknown {
  return untracked(() => Comp(props))
}

type AnyProps = Record<string | symbol, unknown>

/** Getter-preserving merge: later sources win, reads stay reactive. */
export function mergeProps(...sources: (AnyProps | null | undefined)[]): AnyProps {
  const target: AnyProps = {}
  for (const src of sources) {
    if (!src) continue
    for (const key of Reflect.ownKeys(src)) {
      const desc = Object.getOwnPropertyDescriptor(src, key)
      if (desc)
        Object.defineProperty(target, key, { ...desc, configurable: true, enumerable: true })
    }
  }
  return target
}

export function catchError<T>(fn: () => T, handler: ErrorHandler): T | undefined {
  const o = createOwner(Owner, true)
  o.handler = handler
  try {
    return runWith(o, fn)
  } catch (err) {
    handleError(err, o)
    return undefined
  }
}

export interface Context<T> {
  id: symbol
  defaultValue: T
  Provider: (props: { value: T; children?: unknown }) => unknown
}

export function createContext<T>(defaultValue: T): Context<T> {
  const id = Symbol('context')
  return {
    id,
    defaultValue,
    Provider(props) {
      const o = createOwner(Owner, true)
      o.context = new Map([[id, props.value]])
      return runWith(o, () => untracked(() => props.children))
    },
  }
}

export function useContext<T>(ctx: Context<T>): T {
  for (let o = Owner; o; o = o.parent) {
    if (o.context?.has(ctx.id)) return o.context.get(ctx.id) as T
  }
  return ctx.defaultValue
}

interface Mapped<U> {
  value: U
  dispose: () => void
  index: Signal<number> | null
}

/**
 * Keyed by item identity. Each item renders in its own detached root, disposed when the item
 * leaves the list or the owner of the map is disposed.
 */
export function mapArray<T, U>(
  list: () => readonly T[] | null | undefined | false,
  mapFn: (item: T, index: () => number) => U,
): () => U[] {
  let entries = new Map<T, Mapped<U>[]>()
  const parent = Owner
  const withIndex = mapFn.length > 1
  onCleanup(() => {
    for (const bucket of entries.values()) for (const e of bucket) e.dispose()
    entries = new Map()
  })
  return () => {
    const items = list() || []
    return untracked(() => {
      const next = new Map<T, Mapped<U>[]>()
      const out: U[] = []
      for (let i = 0; i < items.length; i++) {
        const item = items[i]!
        const reuse = entries.get(item)
        let e = reuse?.shift()
        if (e) {
          if (e.index && e.index.peek() !== i) e.index.value = i
        } else {
          const index = withIndex ? signal(i) : null
          e = root(
            (dispose) => ({
              value: mapFn(item, index ? () => index.value : () => i),
              dispose,
              index,
            }),
            parent,
          )
        }
        let bucket = next.get(item)
        if (!bucket) next.set(item, (bucket = []))
        bucket.push(e)
        out.push(e.value)
      }
      for (const bucket of entries.values()) for (const e of bucket) e.dispose()
      entries = next
      return out
    })
  }
}
