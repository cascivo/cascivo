import type { Endpoint, Query, ResourceList } from './api.ts'
import { acquire, release, type Entry } from './cache.ts'
import { createComputed, createSignal, onCleanup, untrack } from './data-runtime.ts'
import { open } from './live.ts'

export function query<O>(ep: Endpoint<void, O>): Query<O>
export function query<I, O>(ep: Endpoint<I, O>, input: () => I): Query<O>
export function query<T>(list: ResourceList<T>): Query<T[]>
export function query(
  a: Endpoint<unknown, unknown> | ResourceList<unknown>,
  input?: () => unknown,
): Query<unknown> {
  if ('__resource' in a) return open(a)
  const [entry, setEntry] = createSignal<Entry<unknown>>()
  // Re-runs on every input change; its cleanup releases (and so aborts) the previous request.
  createComputed(() => {
    const e = acquire(a, input?.())
    setEntry(e)
    untrack(() => {
      if ((!e.base && !e.run) || e.s[0]() === 'error') void e.load()
    })
    onCleanup(() => release(e))
  })
  return {
    get data() {
      return entry()?.d[0]()
    },
    get error() {
      return entry()?.e[0]()
    },
    get status() {
      return entry()?.s[0]() ?? 'pending'
    },
    refetch() {
      const e = untrack(entry)
      e?.abort()
      return e ? e.load() : Promise.resolve()
    },
  }
}
