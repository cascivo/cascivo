import { describe, expect, it, vi } from 'vitest'
import { createLocale } from './locale'
import { defineCatalog, defineMessages, t, translateKey } from './messages'

const messages = defineMessages('test', {
  plain: 'Hello',
  greeting: 'Hello {name}',
  items: { one: '{count} item', other: '{count} items' },
})

describe('t()', () => {
  it('returns the default-locale value with zero config', () => {
    createLocale({ default: 'en', supported: ['en', 'de'] })
    expect(t(messages.plain)).toBe('Hello')
  })

  it('interpolates params', () => {
    expect(t(messages.greeting, { name: 'Ada' })).toBe('Hello Ada')
  })

  it('selects plural branches via Intl.PluralRules', () => {
    expect(t(messages.items, { count: 1 })).toBe('1 item')
    expect(t(messages.items, { count: 4 })).toBe('4 items')
  })

  it('resolves a registered catalog and falls back per-key', async () => {
    const store = createLocale({ default: 'en', supported: ['en', 'de'] })
    defineCatalog(messages, 'de', {
      plain: 'Hallo',
      greeting: 'Hallo {name}',
      items: { one: '{count} Eintrag', other: '{count} Einträge' },
    })
    await store.set('de')
    expect(t(messages.plain)).toBe('Hallo')
    expect(t(messages.items, { count: 2 })).toBe('2 Einträge')
    await store.set('en')
    expect(t(messages.plain)).toBe('Hello')
  })

  it('leaves unknown placeholders intact', () => {
    expect(t(messages.greeting, {} as { name: string })).toBe('Hello {name}')
  })

  it('rejects missing params at the type level', () => {
    // @ts-expect-error — 'name' param is required
    t(messages.greeting)
    // @ts-expect-error — plain takes no params
    t(messages.plain, { name: 'x' })
  })

  it('degrades to an empty string instead of throwing on a version-skewed missing message', () => {
    // Simulates an older @cascivo/i18n build lacking a key a newer component references
    // (e.g. builtin.dataTable.previousPage undefined at runtime) — see messages.ts t().
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(t(undefined as any)).toBe('')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(t({} as any)).toBe('')
  })
})

describe('translateKey()', () => {
  it('resolves registered defaults by key', () => {
    createLocale({ default: 'en', supported: ['en', 'de'] })
    expect(translateKey('test.plain')).toBe('Hello')
  })

  it('interpolates params via key', () => {
    expect(translateKey('test.greeting', { name: 'Ada' })).toBe('Hello Ada')
  })

  it('resolves catalog overrides by locale', async () => {
    const store = createLocale({ default: 'en', supported: ['en', 'de'] })
    defineCatalog(messages, 'de', {
      plain: 'Hallo',
      greeting: 'Hallo {name}',
      items: { one: '{count} Eintrag', other: '{count} Einträge' },
    })
    await store.set('de')
    expect(translateKey('test.plain')).toBe('Hallo')
    await store.set('en')
  })

  it('falls back to the key for unknown keys', () => {
    expect(translateKey('nope.missing')).toBe('nope.missing')
  })
})

describe('missing-key dev warning', () => {
  it('warns once per unknown key in translateKey, and returns the key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(translateKey('test.nope')).toBe('test.nope')
    expect(translateKey('test.nope')).toBe('test.nope')
    expect(translateKey('test.other-nope')).toBe('test.other-nope')
    expect(warn).toHaveBeenCalledTimes(2)
    expect(warn.mock.calls[0]?.[0]).toContain('test.nope')
    warn.mockRestore()
  })

  it('warns once when t() gets an undefined message (a version-skewed install)', async () => {
    // A fresh module: the warning is once per session and an earlier test already hit it.
    vi.resetModules()
    const fresh = await import('./messages')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const missing = undefined as unknown as Parameters<typeof t>[0]
    expect(fresh.t(missing)).toBe('')
    expect(fresh.t(missing)).toBe('')
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('is silent in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(translateKey('test.prod-nope')).toBe('test.prod-nope')
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
    vi.unstubAllEnvs()
  })
})
