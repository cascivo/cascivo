import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from './data-runtime.ts'
import { fakeRoom } from './fake-room.ts'
import { ConflictError, ValidationError } from './http.ts'
import { open, resource } from './live.ts'
import type { StandardSchemaV1 } from './api.ts'
import fixtures from './fixtures/room-protocol.json' with { type: 'json' }

interface Task {
  id: string
  version: number
  title: string
}
const schema: StandardSchemaV1<Task> = {
  '~standard': {
    version: 1,
    vendor: 't',
    validate: (v) =>
      typeof v === 'object' &&
      v !== null &&
      'id' in v &&
      typeof v.id === 'string' &&
      'version' in v &&
      typeof v.version === 'number' &&
      'title' in v &&
      typeof v.title === 'string'
        ? { value: { id: v.id, version: v.version, title: v.title } }
        : { issues: [{ message: 'bad' }] },
  },
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}
let room: ReturnType<typeof fakeRoom>
let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  room?.restore()
  vi.useRealTimers()
})

function setup(records: { id: string; version?: number; data: Record<string, unknown> }[] = []) {
  room = fakeRoom({
    url: '/rooms/tasks',
    records,
    validate: (d) => (d.title === '' ? { title: ['cascade.form.valueMissing'] } : undefined),
  })
  const tasks = resource<Task>('tasks', { url: '/rooms/tasks', schema })
  const q = createRoot((d) => {
    dispose = d
    return open(tasks.list)
  })
  return { tasks, q }
}

describe('live', () => {
  it('is pending until the snapshot, then holds validated records', async () => {
    const { q } = setup([{ id: 'a', data: { title: 'A' } }])
    expect(q.status).toBe('pending')
    expect(q.data).toBeUndefined()
    await flush()
    expect(q.status).toBe('success')
    expect(q.data).toEqual([{ id: 'a', version: 1, title: 'A' }])
    expect(room.sockets[0]?.url).toBe('ws://localhost:3000/rooms/tasks/subscribe')
  })

  it('applies patches from the room', async () => {
    const { q } = setup([{ id: 'a', data: { title: 'A' } }])
    await flush()
    room.upsert('b', { title: 'B' })
    room.upsert('a', { title: 'A2' })
    await flush()
    expect(q.data).toEqual([
      { id: 'a', version: 2, title: 'A2' },
      { id: 'b', version: 1, title: 'B' },
    ])
    room.remove('b')
    await flush()
    expect(q.data?.map((t) => t.id)).toEqual(['a'])
  })

  it('applies an upsert only when newer, and a delete leaves a tombstone', async () => {
    const { q } = setup([{ id: 'a', version: 3, data: { title: 'A3' } }])
    await flush()
    room.send({
      type: 'patch',
      op: 'upsert',
      record: { id: 'a', version: 2, data: { title: 'old' } },
    })
    await flush()
    expect(q.data?.[0]?.title).toBe('A3')
    room.send({ type: 'patch', op: 'delete', id: 'a', version: 2 })
    await flush()
    expect(q.data).toHaveLength(1) // held version 3 is newer than the delete
    room.send({ type: 'patch', op: 'delete', id: 'a', version: 3 })
    await flush()
    expect(q.data).toEqual([])
    room.send({
      type: 'patch',
      op: 'upsert',
      record: { id: 'a', version: 1, data: { title: 'recreated' } },
    })
    await flush()
    // The room restarts a recreated record at version 1; socket order makes the delete older.
    expect(q.data?.[0]?.title).toBe('recreated')
    room.send({ type: 'patch', op: 'delete', id: 'a', version: 1 })
    await flush()
    room.send({
      type: 'patch',
      op: 'upsert',
      record: { id: 'a', version: 4, data: { title: 'back' } },
    })
    await flush()
    expect(q.data?.[0]?.title).toBe('back')
  })

  it('reconnects with backoff and the new snapshot replaces the data', async () => {
    vi.useFakeTimers()
    const { q } = setup([{ id: 'a', data: { title: 'A' } }])
    await flush()
    room.upsert('b', { title: 'B' })
    await flush()
    room.drop()
    expect(room.sockets).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(499)
    expect(room.sockets).toHaveLength(0)
    room.remove('b')
    await vi.advanceTimersByTimeAsync(1)
    await flush()
    expect(room.sockets).toHaveLength(1)
    expect(q.data?.map((t) => t.id)).toEqual(['a'])
    room.drop()
    await vi.advanceTimersByTimeAsync(500) // tries reset on open: back to 500ms
    await flush()
    expect(room.sockets).toHaveLength(1)
  })

  it('closes the socket and stops reconnecting when the last subscriber is released', async () => {
    vi.useFakeTimers()
    const { tasks } = setup()
    await flush()
    const second = createRoot((d) => ({ q: open(tasks.list), d }))
    expect(room.sockets).toHaveLength(1)
    dispose?.()
    dispose = undefined
    expect(room.sockets).toHaveLength(1)
    second.d()
    expect(room.sockets).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(10_000)
    await flush()
    expect(room.sockets).toHaveLength(0)
  })

  it('refetch applies GET /snapshot as a snapshot', async () => {
    const { q } = setup([{ id: 'a', data: { title: 'A' } }])
    await flush()
    room.records()[0]!.data.title = 'quiet'
    await q.refetch()
    expect(q.data?.[0]?.title).toBe('quiet')
  })

  it('write applies locally and returns the validated record', async () => {
    const { tasks, q } = setup([{ id: 'a', data: { title: 'A' } }])
    await flush()
    const r = await tasks.write({ id: 'a', version: 1, title: 'A+' }, { version: 1 })
    expect(r).toEqual({ id: 'a', version: 2, title: 'A+' })
    expect(q.data).toEqual([r])
    const made = await tasks.write({ id: 'n', version: 0, title: 'N' }, { version: 0 })
    expect(made.version).toBe(1)
    await flush()
    expect(q.data).toHaveLength(2)
  })

  it('write rejects with ConflictError carrying the validated current record', async () => {
    const { tasks } = setup([{ id: 'a', version: 2, data: { title: 'theirs' } }])
    await flush()
    const err = await tasks
      .write({ id: 'a', version: 1, title: 'mine' }, { version: 1 })
      .catch((e) => e)
    expect(err).toBeInstanceOf(ConflictError)
    expect(err.current).toEqual({ id: 'a', version: 2, title: 'theirs' })
    const gone = await tasks
      .write({ id: 'zz', version: 1, title: 'x' }, { version: 1 })
      .catch((e) => e)
    expect(gone).toBeInstanceOf(ConflictError)
    expect(gone.current).toBeUndefined()
  })

  it('a write while disconnected does not publish a partial list', async () => {
    const { tasks, q } = setup([{ id: 'a', data: { title: 'A' } }])
    await flush()
    room.drop()
    await tasks.write({ id: 'b', version: 0, title: 'B' }, { version: 0 })
    expect(q.data?.map((t) => t.id)).toEqual(['a'])
  })

  it('a 409 for a deleted record drops the stale local copy', async () => {
    const { tasks, q } = setup([{ id: 'a', data: { title: 'A' } }])
    await flush()
    room.remove('a')
    room.sockets.forEach((s) => s.onmessage?.({ data: '{}' } as MessageEvent)) // no-op frame
    await tasks.write({ id: 'a', version: 1, title: 'x' }, { version: 1 }).catch(() => undefined)
    await flush()
    expect(q.data).toEqual([])
  })

  it('write rejects with ValidationError', async () => {
    const { tasks } = setup([{ id: 'a', data: { title: 'A' } }])
    await flush()
    const err = await tasks
      .write({ id: 'a', version: 1, title: '' }, { version: 1 })
      .catch((e) => e)
    expect(err).toBeInstanceOf(ValidationError)
    expect(err.errors).toEqual({ title: 'cascade.form.valueMissing' })
  })

  it('speaks the real room protocol (Rust fixtures)', async () => {
    const { tasks, q } = setup()
    await flush()
    room.send(fixtures.snapshot)
    await flush()
    expect(q.data).toEqual([
      { id: 't1', version: 1, title: 'Ship' },
      { id: 't2', version: 1, title: 'Test' },
    ])
    room.send(fixtures.patchUpsert)
    await flush()
    expect(q.data?.[0]).toEqual({ id: 't1', version: 2, title: 'Shipped' })
    room.send(fixtures.patchDelete)
    await flush()
    expect(q.data?.map((t) => t.id)).toEqual(['t1'])

    const respond = (status: number, body: unknown) => {
      const prev = globalThis.fetch
      globalThis.fetch = async () => new Response(JSON.stringify(body), { status })
      return () => void (globalThis.fetch = prev)
    }
    const rec = { id: 't1', version: 2, title: 'Mine' }
    let undo = respond(200, fixtures.putOk)
    expect((await tasks.write(rec, { version: 1 })).title).toBe('Shipped')
    undo()
    undo = respond(409, fixtures.conflict)
    const c = await tasks.write(rec, { version: 1 }).catch((e) => e)
    expect(c).toBeInstanceOf(ConflictError)
    expect(c.current).toEqual({ id: 't1', version: 2, title: 'Shipped' })
    undo()
    undo = respond(409, fixtures.conflictGone)
    const g = await tasks.write(rec, { version: 3 }).catch((e) => e)
    expect(g).toBeInstanceOf(ConflictError)
    expect(g.current).toBeUndefined()
    undo()
    undo = respond(422, fixtures.invalid)
    const v = await tasks.write(rec, { version: 2 }).catch((e) => e)
    expect(v).toBeInstanceOf(ValidationError)
    expect(v.errors).toEqual({ '': 'livo.room.unknownField', title: 'cascade.form.valueMissing' })
    undo()
  })
})
