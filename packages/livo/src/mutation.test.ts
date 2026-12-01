import { endpoint } from './http.ts'
import { fixture } from './test-schema.ts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Endpoint } from './api.ts'
import { clearCache } from './cache.ts'
import { createRoot } from 'solid-js'
import { createComputed } from './data-runtime.ts'
import { HttpError } from './http.ts'
import { mutation } from './mutation.ts'
import { query } from './query.ts'

type Todo = { done: boolean }
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
const flush = () => new Promise((r) => setTimeout(r, 0))
const todo = endpoint<{ id: number }, Todo>({
  method: 'GET',
  path: '/todos/:id',
  output: fixture<Todo>(),
})
const toggle = endpoint<{ id: number }, Todo>({
  method: 'POST',
  path: '/todos/:id/toggle',
  output: fixture<Todo>(),
})

const defer = () => {
  let res!: (r: Response) => void
  const p = new Promise<Response>((r) => (res = r))
  return { p, res }
}

// GETs answer `{done:false}`; POSTs are handed to the test by id.
function server(posts: Record<string, ReturnType<typeof defer>> = {}) {
  const f = vi.fn((url: string, init: RequestInit) =>
    init.method === 'POST'
      ? (posts[url]?.p ?? Promise.resolve(json({ done: true })))
      : Promise.resolve(json({ done: false })),
  )
  vi.stubGlobal('fetch', f)
  return f
}

afterEach(() => {
  clearCache()
  vi.unstubAllGlobals()
})

const opts = {
  optimistic: (c: import('./api.ts').Cache, i: { id: number }) =>
    c.update(todo, i, () => ({ done: true })),
}

describe('mutation', () => {
  it('shows the optimistic patch before the response, then invalidates', async () => {
    const d = defer()
    const f = server({ '/todos/1/toggle': d })
    await createRoot(async (dispose) => {
      const q = query(todo, () => ({ id: 1 }))
      await flush()
      const m = mutation(toggle, { optimistic: opts.optimistic, invalidates: [todo] })
      const p = m.run({ id: 1 })
      expect(q.data).toEqual({ done: true })
      expect(m.pending).toBe(true)
      d.res(json({ done: true }))
      await p
      expect(m.pending).toBe(false)
      await flush()
      // success invalidated the query: GET ran again (and the server still says false)
      expect(f.mock.calls.filter(([, i]) => i.method === 'GET')).toHaveLength(2)
      expect(q.data).toEqual({ done: false })
      dispose()
    })
  })

  it('a 500 restores every touched entry, sets error and leaves others alone', async () => {
    const d = defer()
    server({ '/todos/1/toggle': d })
    await createRoot(async (dispose) => {
      const q1 = query(todo, () => ({ id: 1 }))
      const q2 = query(todo, () => ({ id: 2 }))
      const q3 = query(todo, () => ({ id: 3 }))
      await flush()
      const m = mutation(toggle, {
        optimistic: (c, i) => {
          c.update(todo, i, () => ({ done: true }))
          c.update(todo, { id: 2 }, () => ({ done: true }))
        },
      })
      const p = m.run({ id: 1 }).catch((e: unknown) => e)
      expect([q1.data, q2.data, q3.data]).toEqual([{ done: true }, { done: true }, { done: false }])
      d.res(json({ why: 'x' }, 500))
      const e = await p
      expect(e).toBeInstanceOf(HttpError)
      expect(m.error).toBe(e)
      expect(m.error).toMatchObject({ status: 500, body: { why: 'x' } })
      expect([q1.data, q2.data, q3.data]).toEqual([
        { done: false },
        { done: false },
        { done: false },
      ])
      m.reset()
      expect(m.error).toBeUndefined()
      dispose()
    })
  })

  it('overlapping runs on different ids roll back independently', async () => {
    const d1 = defer()
    const d2 = defer()
    server({ '/todos/1/toggle': d1, '/todos/2/toggle': d2 })
    await createRoot(async (dispose) => {
      const q1 = query(todo, () => ({ id: 1 }))
      const q2 = query(todo, () => ({ id: 2 }))
      await flush()
      const m = mutation(toggle, opts)
      const p1 = m.run({ id: 1 }).catch(() => 'fail')
      const p2 = m.run({ id: 2 })
      expect([q1.data, q2.data]).toEqual([{ done: true }, { done: true }])
      d1.res(json({}, 500))
      expect(await p1).toBe('fail')
      expect([q1.data, q2.data]).toEqual([{ done: false }, { done: true }])
      expect(m.pending).toBe(true)
      d2.res(json({ done: true }))
      await p2
      expect(m.pending).toBe(false)
      expect(q2.data).toEqual({ done: true })
      dispose()
    })
  })

  it('same-entry overlap: dropping one layer keeps the other', async () => {
    const d1 = defer()
    const d2 = defer()
    server({ '/todos/1/toggle': d1 })
    // second run uses a different path so it can be settled separately
    const other = endpoint<{ id: number }, Todo>({
      method: 'POST',
      path: '/todos/:id/other',
      output: fixture<Todo>(),
    })
    server({ '/todos/1/toggle': d1, '/todos/1/other': d2 })
    await createRoot(async (dispose) => {
      const q = query(todo, () => ({ id: 1 }))
      await flush()
      const a = mutation(toggle, {
        optimistic: (c, i) => c.update(todo, i, (o) => ({ ...o, done: true })),
      })
      const b = mutation(other, {
        optimistic: (c, i) => c.update(todo, i, (o) => ({ ...o, extra: 1 }) as Todo),
      })
      const pa = a.run({ id: 1 }).catch(() => 'fail')
      const pb = b.run({ id: 1 })
      expect(q.data).toEqual({ done: true, extra: 1 })
      d1.res(json({}, 500))
      await pa
      expect(q.data).toEqual({ done: false, extra: 1 })
      d2.res(json({ done: false }))
      await pb
      expect(q.data).toEqual({ done: false, extra: 1 })
      dispose()
    })
  })

  it('has reactive getters', async () => {
    const d = defer()
    server({ '/todos/1/toggle': d })
    await createRoot(async (dispose) => {
      const m = mutation(toggle)
      const seen: boolean[] = []
      createComputed(() => seen.push(m.pending))
      const p = m.run({ id: 1 })
      await flush()
      d.res(json({ done: true }))
      await p
      await flush()
      expect(seen).toEqual([false, true, false])
      dispose()
    })
  })

  it('does nothing optimistic when the entry has no data', async () => {
    server()
    await createRoot(async (dispose) => {
      const m = mutation(toggle, opts)
      await expect(m.run({ id: 9 })).resolves.toEqual({ done: true })
      dispose()
    })
  })
})

describe('cache hygiene', () => {
  it('drops an unsubscribed entry so a revisit refetches', async () => {
    const f = server()
    const dispose = createRoot((d) => {
      query(todo, () => ({ id: 1 }))
      return d
    })
    await flush()
    dispose()
    createRoot(() => query(todo, () => ({ id: 1 })))
    await flush()
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('a settled patch is not applied twice after a refetch', async () => {
    const list = endpoint<void, number[]>({
      method: 'GET',
      path: '/n',
      output: fixture<number[]>(),
    })
    const add = endpoint<{ n: number }, number>({
      method: 'POST',
      path: '/n/add',
      output: fixture<number>(),
    })
    const gate = defer()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init: RequestInit) =>
        url === '/n/add'
          ? init.body?.toString().includes('"n":1')
            ? gate.p
            : Promise.resolve(json(2))
          : Promise.resolve(json([0])),
      ),
    )
    const q = createRoot(() => query(list))
    await flush()
    const patch = (n: number) => ({
      optimistic: (c: import('./api.ts').Cache) =>
        c.update(list, undefined, (o: number[]) => [...o, n]),
      invalidates: [list as Endpoint<unknown, unknown>],
    })
    const a = mutation(add, patch(1)).run({ n: 1 })
    await mutation(add, patch(2)).run({ n: 2 })
    await flush()
    expect(q.data).toEqual([0, 1]) // base [0] from the refetch + pending A only
    gate.res(json(1))
    await a
  })
})
