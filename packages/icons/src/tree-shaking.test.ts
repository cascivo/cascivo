import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * One icon must cost one icon. Two source properties make that true, and both regressed
 * silently once (an adopter importing `Check` from the barrel paid 35.9 KB gz for all of them):
 *
 *  1. Every module-scope `createIcon(...)` call carries `@__PURE__`. Without it a bundler
 *     cannot prove the call is side-effect free and keeps every icon in the barrel.
 *  2. Every `src/single/<Name>.tsx` subpath entry defines its icon and imports only
 *     `../create-icon`. A re-export from `../index` or `../generated` makes the multi-entry
 *     build hoist the whole set into a chunk that every subpath file then imports.
 *
 * `scripts/checks/single-import-size.test.ts` measures the built result; this pins the cause.
 */
const SRC = import.meta.dirname
const SINGLE = join(SRC, 'single')

/** `createIcon(` calls that are not immediately preceded by a purity annotation. */
function unannotated(source: string): string[] {
  return [...source.matchAll(/export const (\w+) = (\/\* @__PURE__ \*\/ )?createIcon\(/g)]
    .filter((m) => m[2] === undefined)
    .map((m) => m[1]!)
}

describe('icon tree-shaking', () => {
  it.each(['index.tsx', 'generated.tsx'])('%s annotates every createIcon call', (file) => {
    expect(unannotated(readFileSync(join(SRC, file), 'utf8'))).toEqual([])
  })

  const entries = readdirSync(SINGLE).filter((f) => f.endsWith('.tsx'))

  it('has a subpath entry per icon', () => {
    expect(entries.length).toBeGreaterThanOrEqual(430)
  })

  it('every subpath entry defines its icon, annotated, from ../create-icon alone', () => {
    const bad = entries.filter((file) => {
      const source = readFileSync(join(SINGLE, file), 'utf8')
      const imports = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1])
      return (
        imports.length !== 1 ||
        imports[0] !== '../create-icon' ||
        !source.includes('/* @__PURE__ */ createIcon(') ||
        unannotated(source).length > 0
      )
    })
    expect(bad).toEqual([])
  })
})
