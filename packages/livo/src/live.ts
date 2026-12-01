import type { Query, Resource, ResourceList, StandardSchemaV1 } from './api.ts'
import { createSignal, onCleanup } from './data-runtime.ts'
import { ConflictError, endpoint, fetchOutput, isObj, parse } from './http.ts'

// One query factory per list, so query.ts can open a `ResourceList<T>` without knowing `T`.
const lists = new WeakMap<object, () => any>() // oxlint-disable-line typescript/no-explicit-any

export const open = <T>(l: ResourceList<T>): Query<T[]> => lists.get(l)?.()

/**
 * A live collection backed by a `cascivo-worker` room at `url` (WebSocket `${url}/subscribe`,
 * `GET ${url}/snapshot`, `PUT ${url}/records/:id`). The wire record is `{ id, version, data }`; the
 * client record is `{ ...data, id, version }` validated by `schema`, which therefore must include
 * `id: string` and `version: number`. One socket per resource, shared by every `query(res.list)`
 * and closed when the last of them is released; it reconnects with backoff and each reconnect's
 * snapshot replaces the data.
 */
export function resource<T>(
  name: string,
  spec: { url: string; schema: StandardSchemaV1<T> },
): Resource<T> {
  const { url, schema } = spec
  const items = new Map<string, { v: number; r: T }>()
  const tomb = new Map<string, number>() // deleted ids -> version: an older upsert must not resurrect
  const [data, setData] = createSignal<T[]>()
  const [status, setStatus] = createSignal<'pending' | 'success' | 'error'>('pending')
  const [error, setError] = createSignal<unknown>()
  let chain = Promise.resolve() // messages apply in arrival order even with an async schema
  let ws: WebSocket | undefined
  let refs = 0
  let synced = false // a write before the first snapshot must not publish a partial list
  let tries = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const emit = () => {
    setData([...items.values()].map((x) => x.r))
    setStatus('success')
    setError(undefined)
  }
  const fail = (e: unknown) => {
    setError(e)
    setStatus('error')
  }
  const one = async (w: unknown) => {
    if (!isObj(w) || typeof w.id !== 'string' || typeof w.version !== 'number' || !isObj(w.data))
      throw new TypeError('livo: bad record')
    return {
      id: w.id,
      v: w.version,
      r: await parse(schema, { ...w.data, id: w.id, version: w.version }),
    }
  }
  const held = (id: string) => Math.max(items.get(id)?.v ?? 0, tomb.get(id) ?? 0)
  const upsert = (x: { id: string; v: number; r: T }) => {
    if (x.v > held(x.id)) items.set(x.id, x)
  }
  const recv = async (m: unknown) => {
    if (!isObj(m)) return
    if (m.type === 'snapshot') {
      const all = await Promise.all((Array.isArray(m.records) ? m.records : []).map(one))
      items.clear()
      tomb.clear()
      synced = true
      all.forEach(upsert)
    } else if (m.type === 'patch' && m.op === 'upsert') {
      const x = await one(m.record)
      // The room restarts a recreated record at version 1; socket order makes any earlier delete older.
      tomb.delete(x.id)
      upsert(x)
    } else if (
      m.type === 'patch' &&
      m.op === 'delete' &&
      typeof m.id === 'string' &&
      typeof m.version === 'number'
    ) {
      if ((items.get(m.id)?.v ?? 0) <= m.version) {
        items.delete(m.id)
        tomb.set(m.id, Math.max(m.version, tomb.get(m.id) ?? 0))
      }
    } else return
    emit()
  }
  const queue = (m: () => unknown) => (chain = chain.then(() => recv(m())).catch(fail))

  const connect = () => {
    const u = new URL(`${url}/subscribe`, location.href)
    u.protocol = u.protocol.replace('http', 'ws')
    const s = (ws = new WebSocket(u))
    s.onopen = () => (tries = 0)
    s.onmessage = (e) => void queue(() => JSON.parse(e.data))
    s.onclose = () => {
      synced = false
      if (refs && ws === s) timer = setTimeout(connect, Math.min(500 * 2 ** tries++, 8000))
    }
  }

  const list: ResourceList<T> = {
    get __resource() {
      return res
    },
  }
  lists.set(list, () => {
    if (!refs++) connect()
    onCleanup(() => {
      if (--refs) return
      clearTimeout(timer)
      const s = ws
      ws = undefined
      s?.close()
    })
    return {
      get data() {
        return data()
      },
      get error() {
        return error()
      },
      get status() {
        return status()
      },
      refetch: () =>
        fetchOutput(endpoint({ method: 'GET', path: `${url}/snapshot` }), undefined).then(
          (j) => queue(() => ({ type: 'snapshot', records: isObj(j) ? j.records : undefined })),
          fail,
        ),
    }
  })

  const res: Resource<T> = {
    name,
    list,
    async write(record, { version }) {
      const r: unknown = record
      if (!isObj(r) || typeof r.id !== 'string')
        throw new TypeError('livo: record needs a string id')
      const { id } = r
      const body: Record<string, unknown> = { ...r }
      delete body.id
      delete body.version
      let out: unknown
      try {
        out = await fetchOutput(
          endpoint({ method: 'PUT', path: `${url}/records/${encodeURIComponent(id)}` }),
          { version: version || null, data: body },
        )
      } catch (e) {
        if (!(e instanceof ConflictError)) throw e
        const cur = await one(e.current).catch(() => undefined)
        if (cur) upsert(cur)
        else if (isObj(e.body) && e.body.current === null) {
          items.delete(id) // someone deleted it: drop our stale copy
          tomb.set(id, Math.max(held(id), version))
        }
        if (synced) emit()
        throw new ConflictError<T | undefined>(409, e.body, cur?.r)
      }
      const x = await one(isObj(out) ? out.record : undefined)
      upsert(x)
      if (synced) emit()
      return x.r
    },
  }
  return res
}
