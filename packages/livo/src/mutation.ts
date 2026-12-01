import type { Cache, Endpoint, Mutation } from './api.ts'
import { find, invalidate, type Handle } from './cache.ts'
import { createSignal } from './data-runtime.ts'
import { fetchOutput } from './http.ts'

export function mutation<I, O>(
  ep: Endpoint<I, O>,
  opts?: {
    optimistic?: (cache: Cache, input: I) => void
    invalidates?: Endpoint<unknown, unknown>[]
  },
): Mutation<I, O> {
  const [n, setN] = createSignal(0)
  const [err, setErr] = createSignal<unknown>()
  return {
    get pending() {
      return n() > 0
    },
    get error() {
      return err()
    },
    reset: () => setErr(undefined),
    async run(input) {
      setErr(undefined)
      setN((c) => c + 1)
      // Per-run layers: overlapping runs roll back only their own patches.
      const mine: Handle[] = []
      try {
        opts?.optimistic?.(
          {
            update(e, i, fn) {
              const h = find(e, i)?.add(fn)
              if (h) mine.push(h)
            },
          },
          input,
        )
        const out = await fetchOutput(ep, input)
        for (const h of mine) h.commit()
        opts?.invalidates?.forEach(invalidate)
        return out
      } catch (x) {
        for (const h of mine) h.drop()
        setErr(() => x)
        throw x
      } finally {
        setN((c) => c - 1)
      }
    },
  }
}
