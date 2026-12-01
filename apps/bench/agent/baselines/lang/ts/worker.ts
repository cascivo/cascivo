// A pure `fetch(Request) => Response` Worker-shaped handler; notes live in memory.
interface Note {
  id: string
  title: string
  body: string
  version: number
}

const notes = new Map<string, Note>() // Map keeps insertion order = creation order

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers })

const withEtag = (note: Note, status = 200): Response =>
  json(note, status, { ETag: `"${note.version}"` })

const notFound = (): Response => json({ error: 'not found' }, 404)

type Parsed = { ok: true; value: unknown } | { ok: false }

async function readJson(request: Request): Promise<Parsed> {
  try {
    return { ok: true, value: JSON.parse(await request.text()) }
  } catch {
    return { ok: false }
  }
}

function validate(input: unknown): { errors: Record<string, string> } | { title: string; body: string } {
  const errors: Record<string, string> = {}
  const obj = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {}
  const title = obj['title']
  const body = obj['body']
  if (typeof title !== 'string') errors['title'] = 'must be a string'
  else if (title.length < 1 || title.length > 100) errors['title'] = 'must be 1 to 100 characters'
  if (typeof body !== 'string') errors['body'] = 'must be a string'
  else if (body.length > 2000) errors['body'] = 'must be at most 2000 characters'
  if (Object.keys(errors).length > 0 || typeof title !== 'string' || typeof body !== 'string') return { errors }
  return { title, body }
}

// Accepts `"3"`, `W/"3"` or a bare 3; anything else never matches a version.
function ifMatchVersion(header: string): number {
  const raw = header.trim().replace(/^W\//, '').replace(/^"(.*)"$/, '$1')
  return /^\d+$/.test(raw) ? Number(raw) : Number.NaN
}

function parseIntParam(raw: string | null, fallback: number): number {
  if (raw === null) return fallback
  return /^-?\d+$/.test(raw.trim()) ? Number(raw) : Number.NaN
}

async function listNotes(url: URL): Promise<Response> {
  const page = parseIntParam(url.searchParams.get('page'), 1)
  const pageSize = parseIntParam(url.searchParams.get('pageSize'), 10)
  const errors: Record<string, string> = {}
  if (!(page >= 1)) errors['page'] = 'must be an integer of at least 1'
  if (!(pageSize >= 1 && pageSize <= 50)) errors['pageSize'] = 'must be an integer from 1 to 50'
  if (Object.keys(errors).length > 0) return json({ errors }, 422)
  const all = [...notes.values()]
  const start = (page - 1) * pageSize
  return json({ items: all.slice(start, start + pageSize), page, pageSize, total: all.length })
}

async function mutate(request: Request, note: Note, isPut: boolean): Promise<Response> {
  const ifMatch = request.headers.get('if-match')
  if (ifMatch === null) return json({ error: 'if-match required' }, 428)
  if (ifMatchVersion(ifMatch) !== note.version) {
    return json({ error: 'version conflict', current: note }, 409)
  }
  if (!isPut) {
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
  return withEtag(note)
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
        const note: Note = { id: crypto.randomUUID(), title: result.title, body: result.body, version: 1 }
        notes.set(note.id, note)
        return withEtag(note, 201)
      }
      return json({ error: 'method not allowed' }, 405)
    }

    const match = /^\/notes\/([^/]+)$/.exec(path)
    if (match) {
      let id: string
      try {
        id = decodeURIComponent(match[1] ?? '')
      } catch {
        return notFound()
      }
      const note = notes.get(id)
      if (!note) return notFound()
      if (method === 'GET') return withEtag(note)
      if (method === 'PUT') return mutate(request, note, true)
      if (method === 'DELETE') return mutate(request, note, false)
      return json({ error: 'method not allowed' }, 405)
    }

    return notFound()
  },
}
