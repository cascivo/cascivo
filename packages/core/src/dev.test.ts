import { afterEach, describe, expect, it, vi } from 'vitest'
import { devWarn, isDev } from './dev.ts'

describe('isDev / devWarn', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('is true outside a production build', () => {
    vi.stubEnv('NODE_ENV', 'test')
    expect(isDev()).toBe(true)
  })

  it('is false when NODE_ENV is production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect(isDev()).toBe(false)
  })

  it('warns in development', () => {
    vi.stubEnv('NODE_ENV', 'development')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    devWarn('cascivo X: something is off')
    expect(warn).toHaveBeenCalledWith('cascivo X: something is off')
  })

  it('is silent in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    devWarn('cascivo X: something is off')
    expect(warn).not.toHaveBeenCalled()
  })

  it('reads process.env.NODE_ENV literally, so DefinePlugin-style bundlers can fold it', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const src = readFileSync(join(import.meta.dirname, 'dev.ts'), 'utf8')
    expect(src).toContain("typeof process !== 'undefined' && process.env.NODE_ENV !== 'production'")
    expect(src).not.toContain('globalThis')
  })
})
