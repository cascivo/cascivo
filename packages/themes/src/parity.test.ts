import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname)
const themeFiles = [
  'dark',
  'flat',
  'light',
  'minimal',
  'warm',
  'midnight',
  'pastel',
  'brutalist',
  'corporate',
  'terminal',
  'cyberpunk',
  'arcade',
  'night',
  'graphite',
  'graphite-dark',
].map((n) => `${n}.css`)

const OPTIONAL = new Set(['--cascivo-dim', '--cascivo-font-sans'])

function tokenKeys(file: string): Set<string> {
  const css = readFileSync(join(SRC, file), 'utf8')
  // --cascivo-dim is the dimming control (set by [data-dim] in night.css), not a theme token.
  // --cascivo-font-sans is a primitive a theme MAY restate (graphite sets Inter): its :root
  // default reads no theme colour, so a theme that leaves it alone still resolves correctly
  // when scoped to a subtree, which is what the identical-set rule protects.
  return new Set(
    [...css.matchAll(/^\s*(--cascivo-[a-z0-9-]+)\s*:/gm)]
      .map((m) => m[1]!)
      .filter((k) => !OPTIONAL.has(k)),
  )
}

describe('theme token parity', () => {
  it('every theme defines the identical set of semantic tokens', () => {
    const [first, ...rest] = themeFiles
    const reference = tokenKeys(first!)
    for (const file of rest) {
      const keys = tokenKeys(file)
      const missing = [...reference].filter((k) => !keys.has(k))
      const extra = [...keys].filter((k) => !reference.has(k))
      expect(missing, `${file} is missing tokens defined in ${first}`).toEqual([])
      expect(extra, `${file} defines tokens missing from ${first}`).toEqual([])
    }
  })

  it('every theme declares the interaction-state opacity tokens', () => {
    for (const file of themeFiles) {
      const keys = tokenKeys(file)
      expect(
        keys.has('--cascivo-disabled-opacity'),
        `${file} missing --cascivo-disabled-opacity`,
      ).toBe(true)
      expect(keys.has('--cascivo-hover-opacity'), `${file} missing --cascivo-hover-opacity`).toBe(
        true,
      )
    }
  })

  // tokens/index.css derives field/item/surface/… from --cascivo-radius-base on :root, and a
  // custom property's var() resolves where it is declared. Scoped to a subtree
  // (`<div data-theme="brutalist">`), a theme that retunes only the base leaves every
  // derivation it did not restate at the root's 6px — rounded rows in a zero-radius theme.
  it('every theme restates each radius token derived from --cascivo-radius-base', () => {
    const tokens = readFileSync(join(SRC, '../../tokens/src/index.css'), 'utf8')
    const derived = [
      ...tokens.matchAll(
        /^\s*(--cascivo-radius-[a-z0-9-]+)\s*:[^;]*var\(--cascivo-radius-base\)/gm,
      ),
    ].map((m) => m[1]!)
    expect(derived.length).toBeGreaterThan(0)
    for (const file of themeFiles) {
      const keys = tokenKeys(file)
      expect(
        derived.filter((k) => !keys.has(k)),
        `${file} does not restate these radius-base derivations`,
      ).toEqual([])
    }
  })
})
