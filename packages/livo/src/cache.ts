import { batch, createSignal } from './data-runtime.ts'
import { build, fetchOutput, type Ep } from './http.ts'

type Layer<O> = { fn: (o: O) => O; done: boolean }
/** Undoes (`drop`) or keeps (`commit`) one optimistic patch. */
export type Handle = { drop(): void; commit(): void }

// Type erasure: the map holds entries of every endpoint's output; callers get them back typed by `ep`.
const map = new Map<string, Entry<any>>() // oxlint-disable-line typescript/no-explicit-any

/** One cached request: the server value (`base`) plus optimistic layers, exposed as signals. */
export class Entry<O> {
  d = createSignal<O | undefined>()
  e = createSignal<unknown>()
  s = createSignal<'pending' | 'success' | 'error'>('pending')
  // Boxed so "no data yet" is distinct from a legitimately falsy/undefined body, without a cast.
  base: { v: O } | undefined
  layers: Layer<O>[] = []
  subs = 0
  ac: AbortController | undefined
  run: Promise<void> | undefined
  ep: Ep<O>
  input: unknown
  constructor(ep: Ep<O>, input: unknown) {
    this.ep = ep
    this.input = input
  }
  /** Shared by equal keys: a second caller gets the request already in flight. */
  load(): Promise<void> {
    return (this.run ??= this.go())
  }
  async go(): Promise<void> {
    const ac = (this.ac = new AbortController())
    if (!this.base) this.s[1]('pending') // stale-while-revalidate: keep showing old data
    try {
      const v = await fetchOutput(this.ep, this.input, ac.signal)
      if (ac.signal.aborted) return
      // Settled patches are already in the server's answer; re-applying them would duplicate rows.
      this.layers = this.layers.filter((l) => !l.done)
      batch(() => {
        this.base = { v }
        this.e[1](undefined)
        this.s[1]('success')
        this.show()
      })
    } catch (x) {
      if (ac.signal.aborted) return
      batch(() => {
        this.e[1](() => x)
        this.s[1]('error')
      })
    } finally {
      if (this.ac === ac) this.run = undefined
    }
  }
  abort(): void {
    this.ac?.abort()
    this.run = undefined
  }
  show(): void {
    const b = this.base
    if (b) this.d[1](() => this.layers.reduce((v, l) => l.fn(v), b.v))
  }
  /** Only a leading run of settled patches may fold into base: an earlier pending one can still roll back. */
  fold(): void {
    for (let b = this.base; b && this.layers[0]?.done; b = this.base) {
      this.base = { v: this.layers[0].fn(b.v) }
      this.layers.shift()
    }
    this.show()
  }
  /** Patches the shown data; only possible once there is data to patch. */
  add(fn: (o: O) => O): Handle | undefined {
    if (!this.base) return
    const l: Layer<O> = { fn, done: false }
    this.layers.push(l)
    this.show()
    return {
      drop: () => {
        this.layers = this.layers.filter((x) => x !== l)
        this.fold()
      },
      commit: () => {
        l.done = true
        this.fold()
      },
    }
  }
}

const key = (ep: Ep, input: unknown) => {
  const { url, body } = build(ep, input)
  return `${ep.method} ${url}${body ?? ''}`
}

export function find<O>(ep: Ep<O>, input: unknown): Entry<O> | undefined {
  return map.get(key(ep, input))
}

export function acquire<O>(ep: Ep<O>, input: unknown): Entry<O> {
  const k = key(ep, input)
  let e = map.get(k)
  if (!e) map.set(k, (e = new Entry(ep, input)))
  e.subs++
  return e
}

export function release(e: Entry<unknown>): void {
  if (--e.subs > 0) return
  e.abort()
  // Dropped (not kept stale) so a revisit refetches; one with pending patches stays for their rollback.
  if (!e.layers.length) map.delete(key(e.ep, e.input))
}

export function invalidate(ep: Ep): void {
  for (const [k, e] of map)
    if (e.ep.method === ep.method && e.ep.path === ep.path) {
      if (e.subs > 0) {
        e.abort()
        void e.load()
      } else map.delete(k)
    }
}

export function clearCache(): void {
  for (const e of map.values()) e.abort()
  map.clear()
}
