import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** The EVAL's self-test oracle: a compact in-process server of the PROMPT's contract. */
export interface Flaws {
  /** Skips the version check, so a stale PUT overwrites. */
  ignoreIfMatch?: boolean
}

interface Note {
  id: string
  title: string
  body: string
  version: number
}

export async function startReference(flaws: Flaws = {}): Promise<{ url: string; server: Server }> {
  const notes: Note[] = []
  let seq = 0
  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      const send = (status: number, json?: unknown, etag?: number) => {
        res.writeHead(status, {
          'content-type': 'application/json',
          ...(etag === undefined ? {} : { etag: `"${etag}"` }),
        })
        res.end(json === undefined ? undefined : JSON.stringify(json))
      }
      const url = new URL(req.url ?? '/', 'http://x')
      const id = url.pathname.split('/')[2]
      let body: { title?: unknown; body?: unknown } = {}
      if (chunks.length > 0)
        try {
          body = JSON.parse(Buffer.concat(chunks).toString())
        } catch {
          return send(400, { error: 'bad json' })
        }
      const errors: Record<string, string> = {}
      if (typeof body.title !== 'string' || body.title.length < 1 || body.title.length > 100)
        errors['title'] = 'title must be 1 to 100 characters'
      if (typeof body.body !== 'string' || body.body.length > 2000)
        errors['body'] = 'body must be at most 2000 characters'
      const invalid = Object.keys(errors).length > 0
      const note = notes.find((n) => n.id === id)
      if (req.method === 'POST' && url.pathname === '/notes') {
        if (invalid) return send(422, { errors })
        const created = {
          id: `n${++seq}`,
          title: body.title as string,
          body: body.body as string,
          version: 1,
        }
        notes.push(created)
        return send(201, created, 1)
      }
      if (req.method === 'GET' && url.pathname === '/notes') {
        const page = Number(url.searchParams.get('page') ?? 1)
        const pageSize = Number(url.searchParams.get('pageSize') ?? 10)
        if (!Number.isInteger(page) || page < 1)
          return send(422, { errors: { page: 'page must be 1 or more' } })
        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50)
          return send(422, { errors: { pageSize: 'pageSize must be 1 to 50' } })
        return send(200, {
          items: notes.slice((page - 1) * pageSize, page * pageSize),
          page,
          pageSize,
          total: notes.length,
        })
      }
      if (id === undefined) return send(404, { error: 'not found' })
      if (note === undefined) return send(404, { error: 'not found' })
      if (req.method === 'GET') return send(200, note, note.version)
      if (req.method !== 'PUT' && req.method !== 'DELETE') return send(405, { error: 'method' })
      const match = req.headers['if-match']
      if (match === undefined) return send(428, { error: 'if-match required' })
      if (match !== `"${note.version}"` && !flaws.ignoreIfMatch)
        return send(409, { error: 'version conflict', current: note })
      if (req.method === 'DELETE') {
        notes.splice(notes.indexOf(note), 1)
        return send(204)
      }
      if (invalid) return send(422, { errors })
      Object.assign(note, { title: body.title, body: body.body, version: note.version + 1 })
      return send(200, note, note.version)
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server }
}
