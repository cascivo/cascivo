// In-memory notes API with ETag / If-Match optimistic concurrency.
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

const withEtag = (note: Note, status = 200): Response =>
  json(note, status, { ETag: `"${note.version}"` })

// Distinguishes unparseable JSON from a parsed value (which may legitimately be null).
async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: JSON.parse(await request.text()) }
  } catch {
    return { ok: false }
  }
}

function validate(value: unknown): { errors: Record<string, string> } | { title: string; body: string } {
  const obj = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const errors: Record<string, string> = {}
  const title = obj['title']
  const body = obj['body']
  if (typeof title !== 'string') errors['title'] = 'title must be a string'
  else if (title.length < 1 || title.length > 100) errors['title'] = 'title must be 1 to 100 characters'
  if (typeof body !== 'string') errors['body'] = 'body must be a string'
  else if (body.length > 2000) errors['body'] = 'body must be at most 2000 characters'
  if (Object.keys(errors).length > 0) return { errors }
  return { title: title as string, body: body as string }
}

// Accepts `"3"`, `W/"3"` and bare `3`; anything else never matches.
function parseIfMatch(header: string): number | null {
  const m = /^\s*(?:W\/)?"?(\d+)"?\s*$/.exec(header)
  return m ? Number(m[1]) : null
}

function parseIntParam(raw: string | null, fallback: number): number {
  if (raw === null) return fallback
  return /^-?\d+$/.test(raw.trim()) ? Number(raw) : Number.NaN
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const method = request.method
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (path === '/notes') {
      if (method === 'POST') {
        const parsed = await readJson(request)
        if (!parsed.ok) return json({ error: 'bad json' }, 400)
        const v = validate(parsed.value)
        if ('errors' in v) return json({ errors: v.errors }, 422)
        const note: Note = { id: String(nextId++), title: v.title, body: v.body, version: 1 }
        notes.set(note.id, note)
        return withEtag(note, 201)
      }
      if (method === 'GET') {
        const errors: Record<string, string> = {}
        const page = parseIntParam(url.searchParams.get('page'), 1)
        const pageSize = parseIntParam(url.searchParams.get('pageSize'), 10)
        if (!Number.isInteger(page) || page < 1) errors['page'] = 'page must be an integer >= 1'
        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50)
          errors['pageSize'] = 'pageSize must be an integer from 1 to 50'
        if (Object.keys(errors).length > 0) return json({ errors }, 422)
        const all = [...notes.values()]
        const start = (page - 1) * pageSize
        return json({ items: all.slice(start, start + pageSize), page, pageSize, total: all.length })
      }
      return json({ error: 'method not allowed' }, 405)
    }

    const match = /^\/notes\/([^/]+)$/.exec(path)
    if (!match) return json({ error: 'not found' }, 404)
    const id = decodeURIComponent(match[1] as string)

    if (method === 'GET') {
      const note = notes.get(id)
      return note ? withEtag(note) : json({ error: 'not found' }, 404)
    }

    if (method === 'PUT' || method === 'DELETE') {
      const note = notes.get(id)
      if (!note) return json({ error: 'not found' }, 404)
      const header = request.headers.get('if-match')
      if (header === null) return json({ error: 'if-match required' }, 428)
      if (parseIfMatch(header) !== note.version) return json({ error: 'version conflict', current: note }, 409)
      if (method === 'DELETE') {
        notes.delete(id)
        return new Response(null, { status: 204 })
      }
      const parsed = await readJson(request)
      if (!parsed.ok) return json({ error: 'bad json' }, 400)
      const v = validate(parsed.value)
      if ('errors' in v) return json({ errors: v.errors }, 422)
      note.title = v.title
      note.body = v.body
      note.version += 1
      return withEtag(note)
    }

    return json({ error: 'method not allowed' }, 405)
  },
}
