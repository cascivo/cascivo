import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CACHE_TTL_MS, cacheDir, fetchCached } from './http.js'
import { fetchRegistry } from './registry.js'

const URL_ = 'https://example.com/registry.json'
const REGISTRY = {
  version: '1.0.0',
  generatedAt: '',
  components: [{ name: 'button', description: 'Btn', category: 'inputs', tags: [] }],
}

describe('cacheDir', () => {
  it('prefers CASCIVO_CACHE_DIR, then XDG_CACHE_HOME, then ~/.cache', () => {
    expect(cacheDir({ CASCIVO_CACHE_DIR: '/c', XDG_CACHE_HOME: '/x' })).toBe('/c')
    expect(cacheDir({ XDG_CACHE_HOME: '/x' })).toBe(join('/x', 'cascivo'))
    // The XDG spec says a relative value is invalid and must be ignored.
    expect(cacheDir({ XDG_CACHE_HOME: 'rel' })).toBe(join(homedir(), '.cache', 'cascivo'))
    expect(cacheDir({})).toBe(join(homedir(), '.cache', 'cascivo'))
  })
})

describe('fetchCached (TTL + ETag disk cache)', () => {
  let dir: string
  let now: number
  let calls: { url: string; headers: Record<string, string> }[]
  let respond: (headers: Record<string, string>) => Response

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascivo-cache-test-'))
    vi.stubEnv('CASCIVO_CACHE_DIR', dir)
    now = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    calls = []
    respond = () =>
      new Response(JSON.stringify(REGISTRY), { status: 200, headers: { etag: '"v1"' } })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : (input as Request).url
      const headers = (init?.headers ?? {}) as Record<string, string>
      calls.push({ url, headers })
      return respond(headers)
    })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    await rm(dir, { recursive: true, force: true })
  })

  it('serves a second read within the TTL from disk, with no network', async () => {
    const first = await fetchRegistry(URL_, { cache: true })
    expect(calls).toHaveLength(1)
    now += CACHE_TTL_MS - 1
    const second = await fetchRegistry(URL_, { cache: true })
    expect(calls).toHaveLength(1)
    expect(second).toEqual(first)
    expect(second.components[0]?.name).toBe('button')
  })

  it('revalidates with If-None-Match after the TTL and reuses the body on 304', async () => {
    await fetchRegistry(URL_, { cache: true })
    now += CACHE_TTL_MS + 1
    respond = (headers) =>
      headers['If-None-Match'] === '"v1"'
        ? new Response(null, { status: 304 })
        : new Response('{}', { status: 200 })
    const again = await fetchRegistry(URL_, { cache: true })
    expect(calls).toHaveLength(2)
    expect(calls[1]?.headers['If-None-Match']).toBe('"v1"')
    expect(again.components[0]?.name).toBe('button')

    // The 304 restarted the TTL: the next read stays off the network.
    now += CACHE_TTL_MS - 1
    await fetchRegistry(URL_, { cache: true })
    expect(calls).toHaveLength(2)
  })

  it('replaces the cached body when revalidation returns a new one', async () => {
    await fetchRegistry(URL_, { cache: true })
    now += CACHE_TTL_MS + 1
    respond = () =>
      new Response(JSON.stringify({ ...REGISTRY, components: [{ name: 'card' }] }), {
        status: 200,
        headers: { etag: '"v2"' },
      })
    expect((await fetchRegistry(URL_, { cache: true })).components[0]?.name).toBe('card')
    expect((await fetchRegistry(URL_, { cache: true })).components[0]?.name).toBe('card')
    expect(calls).toHaveLength(2)
  })

  it.each([
    ['not JSON', 'garbage{'],
    ['the wrong envelope', JSON.stringify({ fetchedAt: 'soon', body: 7 })],
    ['a body that is not a registry', JSON.stringify({ fetchedAt: 1_000_000, body: '{"x":1}' })],
  ])('ignores a corrupt cache entry (%s) and refetches', async (_label, content) => {
    await fetchRegistry(URL_, { cache: true })
    const [file] = await readdir(dir, { recursive: true }).then((f) =>
      f.filter((n) => n.endsWith('.json')),
    )
    await writeFile(join(dir, file!), content)

    const registry = await fetchRegistry(URL_, { cache: true })
    expect(calls).toHaveLength(2)
    expect(calls[1]?.headers['If-None-Match']).toBeUndefined()
    expect(registry.components[0]?.name).toBe('button')
    // …and the refetch repaired the entry.
    expect(JSON.parse(await readFile(join(dir, file!), 'utf8'))).toMatchObject({ etag: '"v1"' })
  })

  it('never caches a body that fails validation', async () => {
    respond = () => new Response('{"components":"nope"}', { status: 200 })
    await expect(fetchRegistry(URL_, { cache: true })).rejects.toThrow(/Invalid registry/)
    expect(await readdir(dir, { recursive: true })).toEqual([])
  })

  it('leaves the network-fresh path (add/update) uncached by this store', async () => {
    await fetchRegistry(URL_)
    await fetchRegistry(URL_)
    expect(calls).toHaveLength(2)
  })

  it('fetchCached hands the parser unknown JSON and returns its result', async () => {
    const out = await fetchCached(URL_, (raw: unknown) => {
      if (typeof raw !== 'object' || raw === null) throw new Error('bad')
      return Object.keys(raw).length
    })
    expect(out).toBe(3)
  })
})
