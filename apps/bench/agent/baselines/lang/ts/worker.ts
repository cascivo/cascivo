// In-memory notes API. Pure `fetch(Request) => Response`, so it also runs on Workers.
interface Note {
  id: string
  title: string
  body: string
  version: number
}

const notes = new Map<string, Note>() // Map keeps insertion (creation) order
let counter = 0

const json = (data: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(data, { status, headers })

const noteResponse = (note: Note, status = 200): Response =>
  json(note, status, { ETag: `"${note.version}"` })

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

type Validated = { ok: true; title: string; body: string } | { ok: false; errors: Record<string, string> }

function validate(input: unknown): Validated {
  const errors: Record<string, string> = {}
  const obj = isObject(input) ? input : {}
  const { title, body } = obj
  if (typeof title !== 'string') errors['title'] = 'title must be a string'
  else if (title.length < 1 || title.length > 100)
    errors['title'] = 'title must be 1 to 100 characters'
  if (typeof body !== 'string') errors['body'] = 'body must be a string'
  else if (body.length > 2000) errors['body'] = 'body must be at most 2000 characters'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, title: title as string, body: body as string }
}

async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: JSON.parse(await request.text()) }
  } catch {
    return { ok: false }
  }
}

const parseIntStrict = (s: string): number | null => (/^-?\d+$/.test(s.trim()) ? Number(s) : null)

function list(url: URL): Response {
  const errors: Record<string, string> = {}
  const pageRaw = url.searchParams.get('page')
  const sizeRaw = url.searchParams.get('pageSize')
  let page = 1
  let pageSize = 10
  if (pageRaw !== null) {
    const n = parseIntStrict(pageRaw)
    if (n === null || n < 1) errors['page'] = 'page must be an integer >= 1'
    else page = n
  }
  if (sizeRaw !== null) {
    const n = parseIntStrict(sizeRaw)
    if (n === null || n < 1 || n > 50) errors['pageSize'] = 'pageSize must be an integer 1 to 50'
    else pageSize = n
  }
  if (Object.keys(errors).length > 0) return json({ errors }, 422)
  const all = [...notes.values()]
  const start = (page - 1) * pageSize
  return json({ items: all.slice(start, start + pageSize), page, pageSize, total: all.length })
}

function matches(header: string, note: Note): boolean {
  const v = header.trim().replace(/^W\//, '')
  return v === `"${note.version}"`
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
        if (v.ok) {
          counter += 1
          const note: Note = { id: String(counter), title: v.title, body: v.body, version: 1 }
          notes.set(note.id, note)
          return noteResponse(note, 201)
        }
        return json({ errors: v.errors }, 422)
      }
      if (method === 'GET') return list(url)
      return json({ error: 'method not allowed' }, 405)
    }

    const m = /^\/notes\/([^/]+)$/.exec(path)
    if (!m) return json({ error: 'not found' }, 404)
    const id = decodeURIComponent(m[1] as string)
    const note = notes.get(id)

    if (method === 'GET') return note ? noteResponse(note) : json({ error: 'not found' }, 404)

    if (method === 'PUT' || method === 'DELETE') {
      if (!note) return json({ error: 'not found' }, 404)
      const ifMatch = request.headers.get('if-match')
      if (ifMatch === null) return json({ error: 'if-match required' }, 428)
      if (!matches(ifMatch, note)) return json({ error: 'version conflict', current: note }, 409)
      if (method === 'DELETE') {
        notes.delete(id)
        return new Response(null, { status: 204 })
      }
      const parsed = await readJson(request)
      if (!parsed.ok) return json({ error: 'bad json' }, 400)
      const v = validate(parsed.value)
      if (v.ok) {
        note.title = v.title
        note.body = v.body
        note.version += 1
        return noteResponse(note)
      }
      return json({ errors: v.errors }, 422)
    }
    return json({ error: 'method not allowed' }, 405)
  },
}
