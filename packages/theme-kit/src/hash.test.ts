import { describe, it, expect } from 'vitest'
import { configToHash, hashToConfig } from './hash'
import { DEFAULT_CONFIG, type ThemeConfig } from './config'

describe('config hash codec', () => {
  it('round-trips the default config', () => {
    expect(hashToConfig(configToHash(DEFAULT_CONFIG))).toEqual(DEFAULT_CONFIG)
  })

  it('round-trips a custom config', () => {
    const custom: ThemeConfig = {
      baseMode: 'dark',
      accentHue: 42,
      accentChroma: 0.15,
      radiusBase: 1.5,
      fontFamily: 'mono',
      presetId: null,
    }
    expect(hashToConfig(configToHash(custom))).toEqual(custom)
  })

  it('produces URL-safe output (no +, /, or =)', () => {
    const hash = configToHash({ ...DEFAULT_CONFIG, accentHue: 359, accentChroma: 0.37 })
    expect(hash).not.toMatch(/[+/=]/)
  })

  it('returns null for empty or malformed input', () => {
    expect(hashToConfig('')).toBeNull()
    expect(hashToConfig('!!!not-base64!!!')).toBeNull()
  })

  it('falls back to defaults for missing fields', () => {
    const hash = configToHash({ baseMode: 'dark' } as ThemeConfig)
    const decoded = hashToConfig(hash)
    expect(decoded?.baseMode).toBe('dark')
    expect(decoded?.accentHue).toBe(DEFAULT_CONFIG.accentHue)
  })

  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  it('clamps out-of-range numbers into the builder ranges', () => {
    const decoded = hashToConfig(encode({ accentHue: 900, accentChroma: 5, radiusBase: 3 }))
    expect(decoded?.accentHue).toBe(360)
    expect(decoded?.accentChroma).toBe(0.3)
    expect(decoded?.radiusBase).toBe(1.5)
    const low = hashToConfig(encode({ accentHue: -20, accentChroma: -1, radiusBase: -1 }))
    expect(low?.accentHue).toBe(0)
    expect(low?.accentChroma).toBe(0.05)
    expect(low?.radiusBase).toBe(0)
  })

  it('snaps radiusBase to the nearest stop', () => {
    expect(hashToConfig(encode({ radiusBase: 0.3 }))?.radiusBase).toBe(0.25)
    expect(hashToConfig(encode({ radiusBase: 0.8 }))?.radiusBase).toBe(0.75)
  })

  it('rejects non-finite and wrongly typed fields', () => {
    const decoded = hashToConfig(
      encode({ accentHue: 'red', accentChroma: null, fontFamily: 'comic', presetId: 7 }),
    )
    expect(decoded).toEqual({ ...DEFAULT_CONFIG, presetId: null })
  })

  it('returns null when the payload is not an object', () => {
    expect(hashToConfig(encode([1, 2]))).toBeNull()
    expect(hashToConfig(encode('light'))).toBeNull()
    expect(hashToConfig(encode(null))).toBeNull()
  })
})
