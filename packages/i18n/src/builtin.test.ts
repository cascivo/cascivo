import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { builtin, createLocale, t, translateKey } from './index'

/*
 * The built-in catalogue is one export per component namespace, re-exported as the `builtin`
 * namespace. That shape is what lets an adopter's bundler keep only the namespaces their
 * components read (`t(builtin.spinner.label)` keeps `spinner`, nothing else): a single object
 * literal cost every component ~6.8 KB gz of every other component's strings (2026-12 sprint
 * finding B2). `scripts/checks/single-import-size.test.ts` measures the built result.
 */
const source = readFileSync(join(import.meta.dirname, 'builtin.ts'), 'utf8')

describe('builtin catalogue', () => {
  it('keeps the public shape: builtin.<namespace>.<key> is a keyed message', () => {
    expect(builtin.spinner.label).toEqual({ key: 'cascade.spinner.label', value: 'Loading' })
    expect(builtin.pagination.pageOf.key).toBe('cascade.pagination.pageOf')
    expect(Object.keys(builtin).length).toBeGreaterThanOrEqual(76)
  })

  it('every namespace key is cascade.<namespace>.<name>', () => {
    for (const [namespace, messages] of Object.entries(builtin)) {
      for (const [name, message] of Object.entries(messages)) {
        expect((message as { key: string }).key).toBe(`cascade.${namespace}.${name}`)
      }
    }
  })

  it('still registers de first-party, with no opt-in', async () => {
    const store = createLocale({ default: 'en', supported: ['en', 'de'] })
    await store.set('de')
    expect(t(builtin.spinner.label)).toBe('Wird geladen')
    expect(t(builtin.pagination.pageOf, { page: 2, total: 5 })).toBe('Seite 2 von 5')
    expect(translateKey('cascade.spinner.label')).toBe('Wird geladen')
    await store.set('en')
    expect(t(builtin.spinner.label)).toBe('Loading')
  })

  it('declares each namespace as one pure, side-effect-free export', () => {
    const exports = [...source.matchAll(/^export const (\w+) = (.*)$/gm)]
    expect(exports.length).toBeGreaterThanOrEqual(76)
    const impure = exports.filter(
      ([, , rest]) => !rest!.startsWith('/* @__PURE__ */ defineBuiltin('),
    )
    expect(impure.map(([, name]) => name)).toEqual([])
    // A module-scope call outside an export (the old `defineCatalog(builtin.x, 'de', …)` blocks)
    // is a side effect that keeps every namespace alive.
    expect(source).not.toMatch(/^[A-Za-z_$][\w$]*\(/m)
  })

  it('is re-exported as a namespace, so member access tree-shakes', () => {
    const index = readFileSync(join(import.meta.dirname, 'index.ts'), 'utf8')
    expect(index).toContain("export * as builtin from './builtin.js'")
  })
})
