/**
 * A development-only REST layer: an in-memory collection per resource behind `fetch('/api/…')`.
 * `GET /api/<r>`, `GET|PUT|PATCH|DELETE /api/<r>/<id>`, `POST /api/<r>`. Installed only when
 * `VITE_MOCK_API=true`; a real or provided API is same-origin and must never be shadowed by it.
 */
type Row = { id: string } & Record<string, unknown>

export function installMockApi(): void {
  const db = new Map<string, Row[]>()
  let seq = 0
  const realFetch = window.fetch.bind(window)
  const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })
  window.fetch = async (input, init) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
      location.href,
    )
    if (!url.pathname.startsWith('/api/')) return realFetch(input, init)
    const [resource, id] = url.pathname.slice('/api/'.length).split('/')
    if (resource === undefined) return json(404, { error: 'not found' })
    const rows = db.get(resource) ?? []
    db.set(resource, rows)
    const method = (init?.method ?? 'GET').toUpperCase()
    const body =
      typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}
    const row = rows.find((r) => r.id === id)
    if (id === undefined && method === 'GET') return json(200, rows)
    if (id === undefined && method === 'POST') {
      const created: Row = { ...body, id: `${resource}-${++seq}` }
      rows.push(created)
      return json(201, created)
    }
    if (row === undefined) return json(404, { error: 'not found' })
    if (method === 'GET') return json(200, row)
    if (method === 'PUT' || method === 'PATCH')
      return json(200, Object.assign(row, body, { id: row.id }))
    if (method === 'DELETE') {
      rows.splice(rows.indexOf(row), 1)
      return json(204)
    }
    return json(405, { error: 'method not allowed' })
  }
}
