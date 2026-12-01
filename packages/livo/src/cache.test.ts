import { endpoint } from './http.ts'
import { fixture } from './test-schema.ts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { acquire, clearCache, find, invalidate, release } from './cache.ts'

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
const get = endpoint<unknown, { n: number }>({
  method: 'GET',
  path: '/items/:id',
  output: fixture<{ n: number }>(),
})
const flush = () => new Promise((r) => setTimeout(r, 0))

afterEach(() => {
  clearCache()
  vi.unstubAllGlobals()
})

describe('cache', () => {
  it('shares one entry and one fetch for equal keys', async () => {
    const f = vi.fn(async () => json({ n: 1 }))
    vi.stubGlobal('fetch', f)
    const a = acquire(get, { id: 1 })
    const b = acquire(get, { id: 1 })
    expect(a).toBe(b)
    await Promise.all([a.load(), b.load()])
    expect(f).toHaveBeenCalledTimes(1)
    expect(a.d[0]()).toEqual({ n: 1 })
    expect(a.s[0]()).toBe('success')
    expect(acquire(get, { id: 2 })).not.toBe(a)
  })

  it('release of the last subscriber aborts the in-flight request', async () => {
    let sig: AbortSignal | undefined
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
      sig = init.signal as AbortSignal
      return new Promise(() => {})
    })
    const a = acquire(get, { id: 1 })
    acquire(get, { id: 1 })
    void a.load()
    release(a)
    expect(sig?.aborted).toBe(false)
    release(a)
    expect(sig?.aborted).toBe(true)
  })

  it('ignores the result of an aborted request', async () => {
    let res!: (r: Response) => void
    vi.stubGlobal('fetch', () => new Promise((r) => (res = r)))
    const a = acquire(get, { id: 1 })
    const p = a.load()
    a.abort()
    res(json({ n: 9 }))
    await p
    expect(a.d[0]()).toBeUndefined()
    expect(a.s[0]()).toBe('pending')
  })

  it('stores errors and keeps stale data on refetch failure', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({ n: 1 }))
      .mockResolvedValueOnce(json({ no: 1 }, 500))
    vi.stubGlobal('fetch', f)
    const a = acquire(get, { id: 1 })
    await a.load()
    await a.load()
    expect(a.s[0]()).toBe('error')
    expect((a.e[0]() as { status: number }).status).toBe(500)
    expect(a.d[0]()).toEqual({ n: 1 })
  })

  it('layers: rollback, commit folding, independent', async () => {
    vi.stubGlobal('fetch', async () => json({ n: 1 }))
    const a = acquire(get, { id: 1 })
    await a.load()
    const l1 = a.add((o) => ({ n: o.n + 10 }))
    const l2 = a.add((o) => ({ n: o.n * 2 }))
    expect(a.d[0]()).toEqual({ n: 22 })
    l1?.drop()
    expect(a.d[0]()).toEqual({ n: 2 })
    l2?.commit()
    expect(a.d[0]()).toEqual({ n: 2 })
    expect(a.layers).toHaveLength(0)
    expect(a.base).toEqual({ v: { n: 2 } })
  })

  it('add is a no-op without data', () => {
    expect(acquire(get, { id: 1 }).add((o) => o)).toBeUndefined()
    expect(find(get, { id: 5 })).toBeUndefined()
  })

  it('invalidate refetches subscribed entries and drops unsubscribed ones', async () => {
    let n = 0
    vi.stubGlobal('fetch', async () => json({ n: ++n }))
    const a = acquire(get, { id: 1 })
    const b = acquire(get, { id: 2 })
    await Promise.all([a.load(), b.load()])
    release(b)
    invalidate(get)
    await flush()
    expect(a.d[0]()).toEqual({ n: 3 })
    expect(find(get, { id: 2 })).toBeUndefined()
    expect(find(get, { id: 1 })).toBe(a)
  })

  it('does not touch other endpoints', async () => {
    vi.stubGlobal('fetch', async () => json({ n: 1 }))
    const a = acquire(get, { id: 1 })
    await a.load()
    invalidate(endpoint({ method: 'GET', path: '/other' }))
    expect(find(get, { id: 1 })).toBe(a)
  })
})
