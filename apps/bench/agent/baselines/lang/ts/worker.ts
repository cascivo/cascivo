interface Note {
  id: string
  title: string
  body: string
  version: number
}

const notes = new Map<string, Note>()

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers })

const withEtag = (note: Note, status = 200): Response =>
  json(note, status, { ETag: `"${note.version}"` })

const notFound = (): Response => json({ error: 'not found' }, 404)

type Parsed = { ok: true; value: unknown } | { ok: false }

async function parseBody(request: Request): Promise<Parsed> {
  try {
    return { ok: true, value: JSON.parse(await request.text()) }
  } catch {
    return { ok: false }
  }
}

function validate(input: unknown): { errors: Record<string, string> } | { title: string; body: string } {
  const obj = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {}
  const errors: Record<string, string> = {}
  const { title, body } = obj
  if (typeof title !== 'string') errors['title'] = 'must be a string'
  else if (title.length < 1 || title.length > 100) errors['title'] = 'must be 1 to 100 characters'
  if (typeof body !== 'string') errors['body'] = 'must be a string'
  else if (body.length > 2000) errors['body'] = 'must be at most 2000 characters'
  if (Object.keys(errors).length > 0) return { errors }
  return { title: title as string, body: body as string }
}

function intParam(raw: string | null, fallback: number): number {
  if (raw === null) return fallback
  return /^-?\d+$/.test(raw.trim()) ? Number(raw) : Number.NaN
}

function list(url: URL): Response {
  const errors: Record<string, string> = {}
  const page = intParam(url.searchParams.get('page'), 1)
  const pageSize = intParam(url.searchParams.get('pageSize'), 10)
  if (!(page >= 1)) errors['page'] = 'must be an integer of at least 1'
  if (!(pageSize >= 1 && pageSize <= 50)) errors['pageSize'] = 'must be an integer from 1 to 50'
  if (Object.keys(errors).length > 0) return json({ errors }, 422)
  const all = [...notes.values()]
  const start = (page - 1) * pageSize
  return json({ items: all.slice(start, start + pageSize), page, pageSize, total: all.length })
}

async function create(request: Request): Promise<Response> {
  const parsed = await parseBody(request)
  if (!parsed.ok) return json({ error: 'bad json' }, 400)
  const v = validate(parsed.value)
  if ('errors' in v) return json({ errors: v.errors }, 422)
  const note: Note = { id: crypto.randomUUID(), title: v.title, body: v.body, version: 1 }
  notes.set(note.id, note)
  return withEtag(note, 201)
}

async function mutate(request: Request, id: string): Promise<Response> {
  const note = notes.get(id)
  if (!note) return notFound()
  const header = request.headers.get('if-match')
  if (header === null) return json({ error: 'if-match required' }, 428)
  const seen = header.trim().replace(/^W\//, '').replace(/^"(.*)"$/, '$1')
  if (seen !== String(note.version)) return json({ error: 'version conflict', current: note }, 409)
  if (request.method === 'DELETE') {
    notes.delete(id)
    return new Response(null, { status: 204 })
  }
  const parsed = await parseBody(request)
  if (!parsed.ok) return json({ error: 'bad json' }, 400)
  const v = validate(parsed.value)
  if ('errors' in v) return json({ errors: v.errors }, 422)
  note.title = v.title
  note.body = v.body
  note.version += 1
  return withEtag(note)
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'
    const method = request.method
    if (path === '/notes') {
      if (method === 'POST') return create(request)
      if (method === 'GET') return list(url)
      return json({ error: 'method not allowed' }, 405)
    }
    const m = /^\/notes\/([^/]+)$/.exec(path)
    if (m) {
      const id = decodeURIComponent(m[1] as string)
      if (method === 'GET') {
        const note = notes.get(id)
        return note ? withEtag(note) : notFound()
      }
      if (method === 'PUT' || method === 'DELETE') return mutate(request, id)
      return json({ error: 'method not allowed' }, 405)
    }
    return notFound()
  },
}
