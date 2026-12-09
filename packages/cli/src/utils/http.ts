import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

const CACHE_DIR = join(homedir(), '.cascivo', 'cache')
const MAX_SIZE = 10 * 1024 * 1024 // 10 MB
const TIMEOUT_MS = 15_000
const MAX_RETRIES = 4

export type FetchFn = (url: string, opts?: RequestInit) => Promise<Response>

let _fetchFn: FetchFn | null = null

export function setFetch(fn: FetchFn): void {
  _fetchFn = fn
}

export function resetFetch(): void {
  _fetchFn = null
}

/**
 * The server answered with an HTTP error status. A 4xx is an answer, not a transport failure:
 * retrying will not change it, and "check your internet connection" would send the reader
 * looking in the wrong place (a 404 from `view nope` used to say exactly that).
 */
export class HttpStatusError extends Error {
  readonly status: number
  readonly url: string
  constructor(status: number, url: string, message = `HTTP ${status} fetching ${url}`) {
    super(message)
    this.name = 'HttpStatusError'
    this.status = status
    this.url = url
  }
}

/** The server answered 200 with a body that is not JSON (an HTML page, a typo'd URL). */
export class NotJsonError extends Error {
  readonly url: string
  constructor(url: string, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause)
    super(
      `${url} did not return JSON (${detail}).\n` +
        '(Expected a cascivo registry JSON document: check the registry URL in cascivo.config.ts, ' +
        'its "registries" entries, or CASCIVO_REGISTRY.)',
    )
    this.name = 'NotJsonError'
    this.url = url
  }
}

/** Parse a response body as JSON, naming the URL and what was expected when it is not. */
function parseJsonBody(text: string, url: string): unknown {
  try {
    const value: unknown = JSON.parse(text)
    return value
  } catch (e) {
    throw new NotJsonError(url, e)
  }
}

/** Whether another attempt could change the outcome. */
function isFinal(e: unknown): boolean {
  return (
    e instanceof NotJsonError || (e instanceof HttpStatusError && e.status >= 400 && e.status < 500)
  )
}

/** The error a fetch loop throws once it gives up: honest about what actually went wrong. */
function fetchFailure(url: string, lastError: unknown): Error {
  if (lastError instanceof HttpStatusError && lastError.status === 404) {
    return new HttpStatusError(404, url, `Not found: ${url} (HTTP 404)`)
  }
  if (lastError instanceof HttpStatusError && isFinal(lastError)) {
    return new HttpStatusError(
      lastError.status,
      url,
      `Request to ${url} failed: ${lastError.message}\n(Check the registry URL and any auth headers in cascivo.config.ts)`,
    )
  }
  if (lastError instanceof NotJsonError) return lastError
  const msg = lastError instanceof Error ? lastError.message : String(lastError)
  return new Error(
    `Network error fetching ${url}: ${msg}\n(Check your internet connection or registry URL)`,
  )
}

// Resolved lazily so test stubs of globalThis.fetch (vi.stubGlobal) are seen
// even when they are installed after this module loads.
function currentFetch(): FetchFn {
  return _fetchFn ?? (globalThis.fetch as FetchFn)
}

function cacheKey(url: string): string {
  return createHash('sha256').update(url).digest('hex')
}

async function getCached(url: string): Promise<unknown | null> {
  try {
    const file = join(CACHE_DIR, cacheKey(url))
    const data = await readFile(file, 'utf8')
    return JSON.parse(data) as unknown
  } catch {
    return null
  }
}

async function setCached(url: string, data: unknown): Promise<void> {
  try {
    await mkdir(CACHE_DIR, { recursive: true })
    await writeFile(join(CACHE_DIR, cacheKey(url)), JSON.stringify(data))
  } catch {
    // cache write failure is non-fatal
  }
}

export async function fetchJson(
  url: string,
  opts: { headers?: Record<string, string>; params?: Record<string, string>; cache?: boolean } = {},
): Promise<unknown> {
  const fullUrl = opts.params ? `${url}?${new URLSearchParams(opts.params).toString()}` : url

  if (opts.cache !== false) {
    const cached = await getCached(fullUrl)
    if (cached !== null) return cached
  }

  let lastError: unknown
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)))
    }
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      let res: Response
      try {
        res = await currentFetch()(fullUrl, {
          headers: { Accept: 'application/json', ...opts.headers },
          signal: controller.signal,
        })
      } finally {
        clearTimeout(timer)
      }

      if (res.status === 401 || res.status === 403 || res.status === 429) {
        let msg = `HTTP ${res.status}`
        try {
          const body: unknown = await res.json()
          if (typeof body === 'object' && body !== null) {
            const detail = (body as Record<string, unknown>)['message']
            if (typeof detail === 'string') msg += `: ${detail}`
          }
        } catch {
          // ignore parse failure
        }
        throw new HttpStatusError(res.status, fullUrl, msg)
      }

      if (!res.ok) throw new HttpStatusError(res.status, fullUrl)

      const len = Number(res.headers.get('content-length') ?? 0)
      if (len > MAX_SIZE) throw new Error(`Response too large (${len} bytes) from ${fullUrl}`)

      const text = await res.text()
      if (text.length > MAX_SIZE) throw new Error(`Response too large from ${fullUrl}`)

      const json = parseJsonBody(text, fullUrl)

      if (opts.cache !== false) await setCached(fullUrl, json)
      return json
    } catch (e) {
      lastError = e
      // Don't retry auth/logic errors
      if (isFinal(e)) break
    }
  }

  throw fetchFailure(fullUrl, lastError)
}

/**
 * Fetch text with the same retry/backoff/timeout/size handling as fetchJson,
 * but no cache — used for component file payloads, which must be fresh and
 * whose failures must fail the install (never silently truncate).
 */
export async function fetchTextRetry(url: string): Promise<string> {
  let lastError: unknown
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)))
    }
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      let res: Response
      try {
        res = await currentFetch()(url, { signal: controller.signal })
      } finally {
        clearTimeout(timer)
      }
      if (!res.ok) throw new HttpStatusError(res.status, url)
      const text = await res.text()
      if (text.length > MAX_SIZE) throw new Error(`Response too large from ${url}`)
      return text
    } catch (e) {
      lastError = e
      // Don't retry client errors
      if (isFinal(e)) break
    }
  }
  throw fetchFailure(url, lastError)
}

/**
 * Network-first JSON fetch with an offline fallback to the last cached copy.
 * Used for the registry index: a fresh copy when reachable, the cached one
 * (with a notice) when not.
 */
export async function fetchJsonFresh(url: string): Promise<unknown> {
  try {
    const json = parseJsonBody(await fetchTextRetry(url), url)
    await setCached(url, json)
    return json
  } catch (e) {
    const cached = await getCached(url)
    if (cached !== null) {
      console.warn(`Could not reach ${url} — using the last cached copy.`)
      return cached
    }
    throw e
  }
}

/** How long a read-only command trusts a cached response before revalidating it. */
export const CACHE_TTL_MS = 10 * 60 * 1000

/**
 * Where read-only commands cache responses: `CASCIVO_CACHE_DIR`, else
 * `$XDG_CACHE_HOME/cascivo`, else `~/.cache/cascivo`.
 */
export function cacheDir(env: NodeJS.ProcessEnv = process.env): string {
  const own = env['CASCIVO_CACHE_DIR']
  if (own) return own
  const xdg = env['XDG_CACHE_HOME']
  // The XDG spec: a relative path is invalid and must be ignored.
  return join(xdg && isAbsolute(xdg) ? xdg : join(homedir(), '.cache'), 'cascivo')
}

interface CacheEntry {
  fetchedAt: number
  etag?: string
  /** The response text exactly as received; parsed and validated on every read. */
  body: string
}

/**
 * Read a cache entry. The file is untrusted input (another process, a crash
 * mid-write, a hand edit), so anything malformed is a miss, never an error.
 */
async function readEntry(file: string): Promise<CacheEntry | null> {
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return null
  }
  if (typeof raw !== 'object' || raw === null) return null
  const fetchedAt: unknown = Reflect.get(raw, 'fetchedAt')
  const body: unknown = Reflect.get(raw, 'body')
  const etag: unknown = Reflect.get(raw, 'etag')
  if (typeof fetchedAt !== 'number' || !Number.isFinite(fetchedAt)) return null
  if (typeof body !== 'string') return null
  return typeof etag === 'string' ? { fetchedAt, etag, body } : { fetchedAt, body }
}

async function writeEntry(file: string, entry: CacheEntry): Promise<void> {
  try {
    await mkdir(join(file, '..'), { recursive: true })
    // Write-then-rename so a concurrent reader never sees half a file.
    const tmp = `${file}.${process.pid}.tmp`
    await writeFile(tmp, JSON.stringify(entry))
    await rename(tmp, file)
  } catch {
    // A cache that cannot be written only costs the next run a fetch.
  }
}

/** Parse cached or fetched text, or null when it is not valid for `parse`. */
function tryParse<T>(text: string, parse: (raw: unknown) => T): T | null {
  try {
    const raw: unknown = JSON.parse(text)
    return parse(raw)
  } catch {
    return null
  }
}

/** GET with the same retry/backoff/timeout/size limits as fetchTextRetry; 304 is a success. */
async function conditionalGet(
  url: string,
  headers: Record<string, string>,
): Promise<{ status: number; etag: string | null; text: string }> {
  let lastError: unknown
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)))
    }
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      let res: Response
      try {
        res = await currentFetch()(url, { headers, signal: controller.signal })
      } finally {
        clearTimeout(timer)
      }
      if (res.status === 304) return { status: 304, etag: res.headers.get('etag'), text: '' }
      if (!res.ok) throw new HttpStatusError(res.status, url)
      const len = Number(res.headers.get('content-length') ?? 0)
      if (len > MAX_SIZE) throw new Error(`Response too large (${len} bytes) from ${url}`)
      const text = await res.text()
      if (text.length > MAX_SIZE) throw new Error(`Response too large from ${url}`)
      return { status: res.status, etag: res.headers.get('etag'), text }
    } catch (e) {
      lastError = e
      if (isFinal(e)) break
    }
  }
  throw fetchFailure(url, lastError)
}

/**
 * Disk-cached JSON GET for read-only commands (`list`, `search`, `view`).
 *
 * Within `CACHE_TTL_MS` the cached body is served with no network. After it,
 * the request is revalidated with `If-None-Match`, and a 304 reuses the body.
 * Unreachable network → the stale copy, with a notice. `parse` receives the
 * JSON as `unknown` on every read, cached or fresh: cached bytes are as
 * untrusted as fetched ones, and a body `parse` rejects is never stored.
 * Commands that write files (`add`, `update`) must not use this: they stay
 * network-fresh.
 */
export async function fetchCached<T>(
  url: string,
  parse: (raw: unknown) => T,
  opts: { headers?: Record<string, string>; params?: Record<string, string> } = {},
): Promise<T> {
  const fullUrl = opts.params ? `${url}?${new URLSearchParams(opts.params).toString()}` : url
  // Keyed by URL and headers, so two tokens for one URL never share an entry.
  const key = createHash('sha256')
    .update(JSON.stringify([fullUrl, opts.headers ?? {}]))
    .digest('hex')
  const file = join(cacheDir(), 'http', `${key}.json`)

  const entry = await readEntry(file)
  const cached = entry ? tryParse(entry.body, parse) : null
  if (entry && cached !== null && Date.now() - entry.fetchedAt < CACHE_TTL_MS) return cached

  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers }
  if (entry?.etag && cached !== null) headers['If-None-Match'] = entry.etag

  let res: Awaited<ReturnType<typeof conditionalGet>>
  try {
    res = await conditionalGet(fullUrl, headers)
  } catch (e) {
    if (entry && cached !== null) {
      console.warn(`Could not reach ${url} — using the cached copy.`)
      return cached
    }
    throw e
  }

  if (res.status === 304 && entry && cached !== null) {
    await writeEntry(file, { ...entry, fetchedAt: Date.now() })
    return cached
  }

  // Throws for an invalid body, which therefore never reaches the cache.
  const value = parse(parseJsonBody(res.text, fullUrl))
  await writeEntry(file, {
    fetchedAt: Date.now(),
    ...(res.etag ? { etag: res.etag } : {}),
    body: res.text,
  })
  return value
}

export { existsSync }
