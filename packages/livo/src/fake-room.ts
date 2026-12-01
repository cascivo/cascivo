import { isObj } from './http.ts'

interface Rec {
  id: string
  version: number
  data: Record<string, unknown>
}

class FakeSocket {
  readyState = 0
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  constructor(
    readonly url: string,
    private room: { sockets: FakeSocket[]; snapshot(): string },
  ) {
    void Promise.resolve().then(() => {
      if (this.readyState !== 0) return
      this.readyState = 1
      this.room.sockets.push(this)
      this.onopen?.()
      this.receive(this.room.snapshot())
    })
  }
  receive(data: string) {
    this.onmessage?.({ data })
  }
  send() {}
  close() {
    if (this.readyState === 3) return
    this.readyState = 3
    const i = this.room.sockets.indexOf(this)
    if (i >= 0) this.room.sockets.splice(i, 1)
    this.onclose?.()
  }
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/**
 * An in-memory `cascivo-worker` room for tests: replaces `globalThis.WebSocket` and wraps
 * `globalThis.fetch` for `${url}/subscribe`, `${url}/snapshot` and `PUT ${url}/records/:id`, with
 * the room's version, 409 and 422 semantics and JSON shapes. Other URLs reach the previous fetch.
 * `validate` returns `{ field: [messages] }` to refuse a write with a 422.
 */
export function fakeRoom(
  opts: {
    url?: string
    records?: { id: string; version?: number; data: Record<string, unknown> }[]
    validate?: (data: Record<string, unknown>) => Record<string, string[]> | undefined
  } = {},
) {
  const base = new URL(opts.url ?? '/rooms/test', globalThis.location?.href ?? 'http://localhost/')
    .href
  const store = new Map<string, Rec>()
  for (const r of opts.records ?? [])
    store.set(r.id, { id: r.id, version: r.version ?? 1, data: r.data })
  const sockets: FakeSocket[] = []
  const snapshot = () => JSON.stringify({ type: 'snapshot', records: [...store.values()] })
  const send = (msg: unknown) => {
    const text = typeof msg === 'string' ? msg : JSON.stringify(msg)
    for (const s of sockets.slice()) s.receive(text)
  }
  const prevWs = globalThis.WebSocket
  const prevFetch = globalThis.fetch
  globalThis.WebSocket = class extends FakeSocket {
    constructor(url: string | URL) {
      super(String(url), { sockets, snapshot })
    }
  } as unknown as typeof WebSocket
  globalThis.fetch = async (input, init) => {
    const href = new URL(
      String(isObj(input) && 'url' in input ? input.url : input),
      globalThis.location?.href ?? base,
    ).href
    const method = init?.method ?? 'GET'
    if (method === 'GET' && href === `${base}/snapshot`)
      return reply(200, { records: [...store.values()] })
    if (method !== 'PUT' || !href.startsWith(`${base}/records/`)) return prevFetch(input, init)
    const id = decodeURIComponent(href.slice(base.length + 9))
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    if (!isObj(body) || !isObj(body.data)) return reply(400, { error: 'bad_body' })
    const cur = store.get(id)
    if ((cur?.version ?? null) !== (body.version ?? null))
      return reply(409, { error: 'stale', current: cur ?? null })
    const errs = opts.validate?.(body.data)
    if (errs)
      return reply(422, {
        error: 'invalid',
        errors: Object.fromEntries(
          Object.entries(errs).map(([k, v]) => [k, v.map((key) => ({ key, args: {} }))]),
        ),
      })
    const record = { id, version: (cur?.version ?? 0) + 1, data: body.data }
    store.set(id, record)
    send({ type: 'patch', op: 'upsert', record })
    return reply(200, { record })
  }
  return {
    sockets,
    records: () => [...store.values()],
    send,
    upsert(id: string, data: Record<string, unknown>) {
      const record = { id, version: (store.get(id)?.version ?? 0) + 1, data }
      store.set(id, record)
      send({ type: 'patch', op: 'upsert', record })
    },
    remove(id: string) {
      const version = store.get(id)?.version
      if (version === undefined) return
      store.delete(id)
      send({ type: 'patch', op: 'delete', id, version })
    },
    drop() {
      for (const s of sockets.slice()) s.close()
    },
    restore() {
      globalThis.WebSocket = prevWs
      globalThis.fetch = prevFetch
    },
  }
}
