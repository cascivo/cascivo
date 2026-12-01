/**
 * The hidden HTTP-level check for the language check (PROPOSAL §5, §7.2): one backend task, built
 * in two server languages. It speaks only HTTP, so it cannot tell Rust from TypeScript. The host
 * starts the attempt's server and passes its origin as `baseUrl` (or BASE_URL).
 */
interface Note {
  id: string
  title: string
  body: string
  version: number
}

class Failure extends Error {}

function expectEqual(what: string, got: unknown, want: unknown): void {
  if (JSON.stringify(got) !== JSON.stringify(want))
    throw new Failure(`${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`)
}

async function call(
  base: string,
  method: string,
  path: string,
  opts: { body?: unknown; raw?: string; ifMatch?: string } = {},
): Promise<{ status: number; json: any; etag: string | null }> {
  const headers: Record<string, string> = {}
  if (opts.body !== undefined || opts.raw !== undefined)
    headers['content-type'] = 'application/json'
  if (opts.ifMatch !== undefined) headers['if-match'] = opts.ifMatch
  const res = await fetch(new URL(path, base), {
    method,
    headers,
    ...(opts.raw !== undefined
      ? { body: opts.raw }
      : opts.body !== undefined
        ? { body: JSON.stringify(opts.body) }
        : {}),
  })
  const text = await res.text()
  let json: unknown = null
  if (text !== '') {
    try {
      json = JSON.parse(text)
    } catch {
      throw new Failure(`${method} ${path}: the body is not JSON: ${text.slice(0, 80)}`)
    }
  }
  return { status: res.status, json, etag: res.headers.get('etag') }
}

const etag = (n: Note) => `"${n.version}"`

export default async function evaluate(
  baseUrl: string = process.env['BASE_URL'] ?? '',
): Promise<void> {
  if (baseUrl === '') throw new Failure('BASE_URL is not set')
  const tag = `eval-${Date.now().toString(36)}`

  // Create, read.
  const created = await call(baseUrl, 'POST', '/notes', {
    body: { title: `${tag} one`, body: 'hello' },
  })
  expectEqual('create: status', created.status, 201)
  const one: Note = created.json
  expectEqual('create: fields', [one.title, one.body, one.version], [`${tag} one`, 'hello', 1])
  if (typeof one.id !== 'string' || one.id === '') throw new Failure('create: no string id')
  expectEqual('create: ETag', created.etag, '"1"')
  const read = await call(baseUrl, 'GET', `/notes/${one.id}`)
  expectEqual('read: status', read.status, 200)
  expectEqual('read: note', read.json, one)
  expectEqual('read: ETag', read.etag, '"1"')
  expectEqual('read: unknown id', (await call(baseUrl, 'GET', '/notes/nope-404')).status, 404)

  // Validation: every invalid field is named, nothing is stored.
  const bad = await call(baseUrl, 'POST', '/notes', { body: { title: '', body: 'x'.repeat(2001) } })
  expectEqual('validation: status', bad.status, 422)
  const fields = Object.keys(bad.json?.errors ?? {}).sort()
  expectEqual('validation: errors name both fields', fields, ['body', 'title'])
  for (const message of Object.values<unknown>(bad.json.errors))
    if (typeof message !== 'string' || message === '')
      throw new Failure('validation: empty message')
  const longTitle = await call(baseUrl, 'POST', '/notes', {
    body: { title: 't'.repeat(101), body: '' },
  })
  expectEqual('validation: 101-char title', longTitle.status, 422)
  const notString = await call(baseUrl, 'POST', '/notes', { body: { title: 5, body: 'b' } })
  expectEqual(
    'validation: non-string title',
    [notString.status, Object.keys(notString.json?.errors ?? {})],
    [422, ['title']],
  )
  const edge = await call(baseUrl, 'POST', '/notes', {
    body: { title: 't'.repeat(100), body: 'x'.repeat(2000) },
  })
  expectEqual('validation: limits are inclusive', edge.status, 201)
  expectEqual(
    'validation: bad json',
    (await call(baseUrl, 'POST', '/notes', { raw: '{nope' })).status,
    400,
  )

  // Optimistic concurrency.
  const updated = await call(baseUrl, 'PUT', `/notes/${one.id}`, {
    body: { title: `${tag} one v2`, body: 'edited' },
    ifMatch: etag(one),
  })
  expectEqual('update: status', updated.status, 200)
  expectEqual('update: version', updated.json?.version, 2)
  expectEqual('update: ETag', updated.etag, '"2"')
  const stale = await call(baseUrl, 'PUT', `/notes/${one.id}`, {
    body: { title: 'stale write', body: 'lost' },
    ifMatch: etag(one),
  })
  expectEqual('stale update: status', stale.status, 409)
  expectEqual('stale update: current', stale.json?.current, updated.json)
  expectEqual(
    'stale update: changed nothing',
    (await call(baseUrl, 'GET', `/notes/${one.id}`)).json,
    updated.json,
  )
  expectEqual(
    'missing If-Match',
    (await call(baseUrl, 'PUT', `/notes/${one.id}`, { body: { title: 'a', body: '' } })).status,
    428,
  )
  const invalid = await call(baseUrl, 'PUT', `/notes/${one.id}`, {
    body: { title: '', body: '' },
    ifMatch: '"2"',
  })
  expectEqual(
    'invalid update',
    [invalid.status, Object.keys(invalid.json?.errors ?? {})],
    [422, ['title']],
  )
  expectEqual(
    'invalid update: version unchanged',
    (await call(baseUrl, 'GET', `/notes/${one.id}`)).json?.version,
    2,
  )
  expectEqual(
    'update: unknown id',
    (
      await call(baseUrl, 'PUT', '/notes/nope-404', {
        body: { title: 'a', body: '' },
        ifMatch: '"1"',
      })
    ).status,
    404,
  )

  // Pagination, over notes this run created, in creation order.
  const titles: string[] = []
  for (let i = 0; i < 5; i++) {
    const title = `${tag} page ${i}`
    titles.push(title)
    expectEqual(
      'page setup',
      (await call(baseUrl, 'POST', '/notes', { body: { title, body: '' } })).status,
      201,
    )
  }
  const first = await call(baseUrl, 'GET', '/notes?page=1&pageSize=2')
  expectEqual('page: status', first.status, 200)
  expectEqual(
    'page: meta',
    [first.json?.page, first.json?.pageSize, first.json?.items?.length],
    [1, 2, 2],
  )
  const total: number = first.json.total
  if (!Number.isInteger(total) || total < 7)
    throw new Failure(`page: total ${total} is below the 7 notes stored`)
  const seen: Note[] = []
  const lastPage = Math.ceil(total / 2)
  for (let p = 1; p <= lastPage; p++)
    seen.push(...(await call(baseUrl, 'GET', `/notes?page=${p}&pageSize=2`)).json.items)
  expectEqual(
    'page: every note once',
    [seen.length, new Set(seen.map((n) => n.id)).size],
    [total, total],
  )
  expectEqual(
    'page: creation order',
    seen.filter((n) => n.title.startsWith(`${tag} page`)).map((n) => n.title),
    titles,
  )
  expectEqual(
    'page: past the end',
    (await call(baseUrl, 'GET', `/notes?page=${lastPage + 1}&pageSize=2`)).json?.items,
    [],
  )
  expectEqual('page: defaults', (await call(baseUrl, 'GET', '/notes')).json?.pageSize, 10)
  for (const q of ['pageSize=0', 'pageSize=51', 'page=0']) {
    const r = await call(baseUrl, 'GET', `/notes?${q}`)
    expectEqual(
      `page: ${q}`,
      [r.status, Object.keys(r.json?.errors ?? {})],
      [422, [q.split('=')[0]]],
    )
  }

  // Delete.
  const doomed = (
    await call(baseUrl, 'POST', '/notes', { body: { title: `${tag} doomed`, body: '' } })
  ).json as Note
  expectEqual(
    'delete: missing If-Match',
    (await call(baseUrl, 'DELETE', `/notes/${doomed.id}`)).status,
    428,
  )
  expectEqual(
    'delete: stale',
    (await call(baseUrl, 'DELETE', `/notes/${doomed.id}`, { ifMatch: '"9"' })).status,
    409,
  )
  expectEqual(
    'delete: status',
    (await call(baseUrl, 'DELETE', `/notes/${doomed.id}`, { ifMatch: etag(doomed) })).status,
    204,
  )
  expectEqual('delete: then 404', (await call(baseUrl, 'GET', `/notes/${doomed.id}`)).status, 404)
  expectEqual(
    'delete: unknown id',
    (await call(baseUrl, 'DELETE', '/notes/nope-404', { ifMatch: '"1"' })).status,
    404,
  )
}
