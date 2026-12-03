/**
 * A Playwright `storageState` file (cookies + localStorage), read once and validated.
 *
 * The file is a payload this package did not produce, so it is bound as `unknown` and
 * rebuilt field by field: nothing unvalidated reaches the browser, and an error names the
 * offending path, never a value (a cookie value is a credential).
 */
import { readFileSync } from 'node:fs'

export interface StorageCookie {
  name: string
  value: string
  domain?: string
  url?: string
  path?: string
  expires?: number
  httpOnly?: boolean
  secure?: boolean
  sameSite?: 'Strict' | 'Lax' | 'None'
}

export interface StorageState {
  cookies: StorageCookie[]
  origins: { origin: string; localStorage: { name: string; value: string }[] }[]
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const fail = (path: string, what: string): never => {
  throw new Error(`@cascivo/design: invalid storage state: ${path} ${what}`)
}

function str(obj: Record<string, unknown>, key: string, at: string): string {
  const v = obj[key]
  return typeof v === 'string' ? v : fail(`${at}.${key}`, 'must be a string')
}

function cookie(raw: unknown, at: string): StorageCookie {
  if (!isRecord(raw)) return fail(at, 'must be an object')
  const out: StorageCookie = { name: str(raw, 'name', at), value: str(raw, 'value', at) }
  // Playwright needs either a url or a domain + path to place the cookie.
  if (raw['url'] !== undefined) out.url = str(raw, 'url', at)
  else {
    out.domain = str(raw, 'domain', at)
    out.path = raw['path'] === undefined ? '/' : str(raw, 'path', at)
  }
  if (raw['expires'] !== undefined) {
    if (typeof raw['expires'] !== 'number') fail(`${at}.expires`, 'must be a number')
    out.expires = raw['expires'] as number
  }
  for (const key of ['httpOnly', 'secure'] as const) {
    if (raw[key] === undefined) continue
    if (typeof raw[key] !== 'boolean') fail(`${at}.${key}`, 'must be a boolean')
    out[key] = raw[key] as boolean
  }
  const same = raw['sameSite']
  if (same !== undefined) {
    if (same !== 'Strict' && same !== 'Lax' && same !== 'None') {
      fail(`${at}.sameSite`, 'must be Strict, Lax or None')
    }
    out.sameSite = same as StorageCookie['sameSite'] & string
  }
  return out
}

function origin(raw: unknown, at: string): StorageState['origins'][number] {
  if (!isRecord(raw)) return fail(at, 'must be an object')
  const items = raw['localStorage'] ?? []
  if (!Array.isArray(items)) return fail(`${at}.localStorage`, 'must be an array')
  return {
    origin: str(raw, 'origin', at),
    localStorage: items.map((item: unknown, i) => {
      const where = `${at}.localStorage[${i}]`
      if (!isRecord(item)) return fail(where, 'must be an object')
      return { name: str(item, 'name', where), value: str(item, 'value', where) }
    }),
  }
}

/** Read and validate a storage-state file; throws one clear line on any problem. */
export function readStorageState(path: string): StorageState {
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    throw new Error(`@cascivo/design: cannot read ${path} (--storage-state)`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(`@cascivo/design: ${path} is not valid JSON (--storage-state)`)
  }
  if (!isRecord(parsed)) return fail('storage state', 'must be a JSON object with cookies/origins')
  const cookies = parsed['cookies'] ?? []
  const origins = parsed['origins'] ?? []
  if (!Array.isArray(cookies)) return fail('cookies', 'must be an array')
  if (!Array.isArray(origins)) return fail('origins', 'must be an array')
  return {
    cookies: cookies.map((c: unknown, i) => cookie(c, `cookies[${i}]`)),
    origins: origins.map((o: unknown, i) => origin(o, `origins[${i}]`)),
  }
}
