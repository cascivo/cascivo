interface Note {
  id: string
  title: string
  body: string
  version: number
}

const notes = new Map<string, Note>()
let nextId = 1

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers })

const noteResponse = (note: Note, status = 200): Response =>
  json(note, status, { ETag: `"${note.version}"` })

type Parsed = { ok: true; value: unknown } | { ok: false }

async function readJson(request: Request): Promise<Parsed> {
  try {
    return { ok: true, value: JSON.parse(await request.text()) }
  } catch {
    return { ok: false }
  }
}

function validate(value: unknown): { errors: Record<string, string> } | { title: string; body: string } {
  const obj = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const errors: Record<string, string> = {}
  const { title, body } = obj
  if (typeof title !== 'string') errors['title'] = 'title must be a string'
  else if (title.length < 1 || title.length > 100) errors['title'] = 'title must be 1 to 100 characters'
  if (typeof body !== 'string') errors['body'] = 'body must be a string'
  else if (body.length > 2000) errors['body'] = 'body must be at most 2000 characters'
  if (Object.keys(errors).length > 0) return { errors }
  return { title: title as string, body: body as string }
}

function parseIntParam(raw: string | null, fallback: number): number {
  if (raw === null) return fallback
  return /^-?\d+$/.test(raw.trim()) ? Number(raw) : Number.NaN
}

function listNotes(url: URL): Response {
  const errors: Record<string, string> = {}
  const page = parseIntParam(url.searchParams.get('page'), 1)
  const pageSize = parseIntParam(url.searchParams.get('pageSize'), 10)
  if (!(page >= 1)) errors['page'] = 'page must be an integer of at least 1'
  if (!(pageSize >= 1 && pageSize <= 50)) errors['pageSize'] = 'pageSize must be an integer from 1 to 50'
  if (Object.keys(errors).length > 0) return json({ errors }, 422)
  const all = [...notes.values()]
  const start = (page - 1) * pageSize
  return json({ items: all.slice(start, start + pageSize), page, pageSize, total: all.length })
}

async function mutate(request: Request, note: Note): Promise<Response> {
  const ifMatch = request.headers.get('if-match')
  if (ifMatch === null) return json({ error: 'if-match required' }, 428)
  const seen = ifMatch.trim().replace(/^W\//, '').replace(/^"(.*)"$/, '$1')
  if (seen !== String(note.version)) return json({ error: 'version conflict', current: note }, 409)
  if (request.method === 'DELETE') {
    notes.delete(note.id)
    return new Response(null, { status: 204 })
  }
  const parsed = await readJson(request)
  if (!parsed.ok) return json({ error: 'bad json' }, 400)
  const result = validate(parsed.value)
  if ('errors' in result) return json({ errors: result.errors }, 422)
  note.title = result.title
  note.body = result.body
  note.version += 1
  return noteResponse(note)
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'
    const method = request.method

    if (path === '/notes') {
      if (method === 'GET') return listNotes(url)
      if (method === 'POST') {
        const parsed = await readJson(request)
        if (!parsed.ok) return json({ error: 'bad json' }, 400)
        const result = validate(parsed.value)
        if ('errors' in result) return json({ errors: result.errors }, 422)
        const note: Note = { id: String(nextId++), title: result.title, body: result.body, version: 1 }
        notes.set(note.id, note)
        return noteResponse(note, 201)
      }
      return json({ error: 'method not allowed' }, 405)
    }

    const match = /^\/notes\/([^/]+)$/.exec(path)
    if (match) {
      const note = notes.get(decodeURIComponent(match[1] ?? ''))
      if (method === 'GET') return note ? noteResponse(note) : json({ error: 'not found' }, 404)
      if (method === 'PUT' || method === 'DELETE') {
        if (!note) return json({ error: 'not found' }, 404)
        return mutate(request, note)
      }
      return json({ error: 'method not allowed' }, 405)
    }
    return json({ error: 'not found' }, 404)
  },
}
