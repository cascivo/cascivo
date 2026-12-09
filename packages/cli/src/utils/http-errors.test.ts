import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fetchCached,
  fetchJson,
  fetchTextRetry,
  HttpStatusError,
  NotJsonError,
  resetFetch,
  setFetch,
} from './http.js'

const URL_ = 'https://registry.example/r/nope.json'

describe('fetch error messages', () => {
  let dir: string
  let calls: number
  let respond: () => Response

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascivo-http-errors-'))
    vi.stubEnv('CASCIVO_CACHE_DIR', dir)
    calls = 0
    setFetch(async () => {
      calls++
      return respond()
    })
  })

  afterEach(async () => {
    resetFetch()
    vi.unstubAllEnvs()
    await rm(dir, { recursive: true, force: true })
  })

  const fetchers: [string, () => Promise<unknown>][] = [
    ['fetchJson', () => fetchJson(URL_, { cache: false })],
    ['fetchTextRetry', () => fetchTextRetry(URL_)],
    ['fetchCached', () => fetchCached(URL_, (raw) => raw)],
  ]

  it.each(fetchers)(
    '%s: a 404 is "not found", not a network error, and is not retried',
    async (_, f) => {
      respond = () => new Response('missing', { status: 404 })
      const error: unknown = await f().catch((e: unknown) => e)
      expect(error).toBeInstanceOf(HttpStatusError)
      expect(error instanceof HttpStatusError && error.status).toBe(404)
      expect(String(error)).toContain(`Not found: ${URL_}`)
      expect(String(error)).not.toMatch(/internet connection/)
      expect(calls).toBe(1)
    },
  )

  it.each(fetchers.filter(([name]) => name !== 'fetchTextRetry'))(
    '%s: a body that is not JSON names the URL and what was expected, without retrying',
    async (_, f) => {
      respond = () => new Response('<!doctype html><title>Home</title>', { status: 200 })
      const error: unknown = await f().catch((e: unknown) => e)
      expect(error).toBeInstanceOf(NotJsonError)
      expect(String(error)).toContain(`${URL_} did not return JSON`)
      expect(String(error)).toContain('Expected a cascivo registry JSON document')
      expect(calls).toBe(1)
    },
  )
})
