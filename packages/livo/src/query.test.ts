import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Endpoint, StandardSchemaV1 } from './api.ts'
import { clearCache } from './cache.ts'
import { createRoot } from 'solid-js'
import { createComputed, createSignal } from './data-runtime.ts'
import { HttpError, SchemaError } from './http.ts'
import { query } from './query.ts'

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
const flush = () => new Promise((r) => setTimeout(r, 0))
const item: Endpoint<{ id: number }, { n: number }> = { method: 'GET', path: '/items/:id' }
const all: Endpoint<void, number[]> = { method: 'GET', path: '/all' }

// Hand-rolled Standard Schema: `{ n: number }` or an issue.
const schema: StandardSchemaV1<{ n: number }> = {
  '~standard': {
    version: 1,
    vendor: 'test',
    validate: (v) =>
      typeof v === 'object' && v !== null && 'n' in v && typeof v.n === 'number'
        ? { value: { n: v.n } }
        : { issues: [{ message: 'bad n' }] },
  },
}

afterEach(() => {
  clearCache()
  vi.unstubAllGlobals()
})

describe('query', () => {
  it('loads data, status goes pending -> success', async () => {
    vi.stubGlobal('fetch', async () => json({ n: 1 }))
    await createRoot(async (dispose) => {
      const q = query(item, () => ({ id: 1 }))
      expect(q.status).toBe('pending')
      expect(q.data).toBeUndefined()
      await flush()
      expect(q.status).toBe('success')
      expect(q.data).toEqual({ n: 1 })
      dispose()
    })
  })

  it('dedupes equal keys into one fetch', async () => {
    const f = vi.fn(async () => json({ n: 1 }))
    vi.stubGlobal('fetch', f)
    await createRoot(async (dispose) => {
      const a = query(item, () => ({ id: 1 }))
      const b = query(item, () => ({ id: 1 }))
      await flush()
      expect(f).toHaveBeenCalledTimes(1)
      expect(a.data).toEqual(b.data)
      dispose()
    })
  })

  it('works without an input thunk', async () => {
    const f = vi.fn(async () => json([1, 2]))
    vi.stubGlobal('fetch', f)
    await createRoot(async (dispose) => {
      const q = query(all)
      await flush()
      expect(q.data).toEqual([1, 2])
      expect(f.mock.calls[0]?.[0]).toBe('/all')
      dispose()
    })
  })

  it('an input change aborts the old request and loads the new one', async () => {
    const signals: AbortSignal[] = []
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (init.signal) signals.push(init.signal)
      return url.endsWith('/1') ? new Promise(() => {}) : Promise.resolve(json({ n: 2 }))
    })
    await createRoot(async (dispose) => {
      const [id, setId] = createSignal(1)
      const q = query(item, () => ({ id: id() }))
      expect(signals[0]?.aborted).toBe(false)
      setId(2)
      expect(signals[0]?.aborted).toBe(true)
      await flush()
      expect(q.data).toEqual({ n: 2 })
      dispose()
    })
  })

  it('disposing the owner aborts the in-flight request', async () => {
    let sig: AbortSignal | undefined
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
      sig = init.signal as AbortSignal
      return new Promise(() => {})
    })
    createRoot((dispose) => {
      query(item, () => ({ id: 1 }))
      dispose()
    })
    expect(sig?.aborted).toBe(true)
  })

  it('stores HttpError with status and body', async () => {
    vi.stubGlobal('fetch', async () => json({ msg: 'nope' }, 404))
    await createRoot(async (dispose) => {
      const q = query(item, () => ({ id: 1 }))
      await flush()
      expect(q.status).toBe('error')
      expect(q.error).toBeInstanceOf(HttpError)
      expect(q.error).toMatchObject({ status: 404, body: { msg: 'nope' } })
      dispose()
    })
  })

  it('parses output with a Standard Schema; a failure is a SchemaError', async () => {
    const ep: Endpoint<void, { n: number }> = { method: 'GET', path: '/s', output: schema }
    vi.stubGlobal('fetch', async () => json({ n: 'x' }))
    await createRoot(async (dispose) => {
      const q = query(ep)
      await flush()
      expect(q.status).toBe('error')
      expect(q.error).toBeInstanceOf(SchemaError)
      expect(q.data).toBeUndefined()
      dispose()
    })
  })

  it('exposes reactive getters', async () => {
    vi.stubGlobal('fetch', async () => json({ n: 7 }))
    await createRoot(async (dispose) => {
      const q = query(item, () => ({ id: 1 }))
      const seen: unknown[] = []
      createComputed(() => seen.push(q.status, q.data))
      await flush()
      expect(seen).toEqual(['pending', undefined, 'success', { n: 7 }])
      dispose()
    })
  })

  it('refetch reloads, keeps stale data, and never rejects', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({ n: 1 }))
      .mockResolvedValueOnce(json({}, 500))
      .mockResolvedValueOnce(json({ n: 3 }))
    vi.stubGlobal('fetch', f)
    await createRoot(async (dispose) => {
      const q = query(item, () => ({ id: 1 }))
      await flush()
      await q.refetch()
      expect(q.status).toBe('error')
      expect(q.data).toEqual({ n: 1 })
      await q.refetch()
      expect(q.status).toBe('success')
      expect(q.error).toBeUndefined()
      expect(q.data).toEqual({ n: 3 })
      dispose()
    })
  })
})

describe('input mapping', () => {
  it('a primitive with no :param throws instead of sharing one cache key', () => {
    vi.stubGlobal('fetch', vi.fn())
    const ep: Endpoint<string, string> = { method: 'GET', path: '/search' }
    expect(() => createRoot(() => query(ep, () => 'x'))).toThrow(TypeError)
  })
})
