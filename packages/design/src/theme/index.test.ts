import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contrastRatio, parseOklch, type RGB } from '../shared/color.ts'
import { theme } from './index.ts'
import { CONTRAST_PAIRS } from './pairs.ts'

/** Declarations of a generated stylesheet, read back from the CSS text. */
function declarations(css: string): Map<string, string> {
  return new Map(
    [...css.matchAll(/^\s*(--cascivo-[a-z0-9-]+)\s*:\s*([^;]+);/gm)].map((m) => [m[1]!, m[2]!]),
  )
}

/** Resolve a token to linear sRGB the way a browser would: follow `var()`, parse `oklch()`. */
function resolve(decls: Map<string, string>, name: string, depth = 0): RGB {
  const value = decls.get(name)
  if (value === undefined || depth > 4) throw new Error(`cannot resolve ${name}`)
  const ref = /^var\((--cascivo-[a-z0-9-]+)\)$/.exec(value)
  return ref ? resolve(decls, ref[1]!, depth + 1) : parseOklch(value)
}

// Every corner of the hue wheel, plus the seeds that break naive generators.
const SEEDS = [
  '#0079bf',
  '#ff0000',
  '#ff8800',
  '#ffe600',
  '#a3e635',
  '#00c853',
  '#00e5ff',
  '#7c3aed',
  '#ff4fa3',
  '#ffffff',
  '#000000',
  '#808080',
  '#fefce8',
  '#1e1b4b',
]

describe('theme', () => {
  it('defines exactly the semantic tokens the shipped themes define', () => {
    const light = readFileSync(new URL('../../../themes/src/light.css', import.meta.url), 'utf8')
    const expected = new Set(
      [...light.matchAll(/^\s*(--cascivo-[a-z0-9-]+)\s*:/gm)].map((m) => m[1]!),
    )
    for (const mode of ['light', 'dark'] as const) {
      const keys = new Set(declarations(theme({ seed: '#0079bf', mode }).css).keys())
      expect(
        [...expected].filter((k) => !keys.has(k)),
        `${mode}: missing`,
      ).toEqual([])
      expect(
        [...keys].filter((k) => !expected.has(k)),
        `${mode}: extra`,
      ).toEqual([])
    }
  })

  it('every text/surface pair passes WCAG AA for every seed, in both modes', () => {
    expect(CONTRAST_PAIRS.length).toBeGreaterThan(40)
    for (const seed of SEEDS) {
      for (const mode of ['light', 'dark'] as const) {
        const decls = declarations(theme({ seed, mode }).css)
        for (const [fg, bg] of CONTRAST_PAIRS) {
          const ratio = contrastRatio(resolve(decls, fg), resolve(decls, bg))
          expect(ratio, `${seed} ${mode}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('every colour it prints is inside the sRGB gamut', () => {
    for (const seed of SEEDS) {
      for (const value of declarations(theme(seed).css).values()) {
        if (!/^oklch\([\d. ]+\)$/.test(value)) continue
        for (const channel of parseOklch(value)) {
          expect(channel, `${seed}: ${value}`).toBeGreaterThanOrEqual(-0.002)
          expect(channel, `${seed}: ${value}`).toBeLessThanOrEqual(1.002)
        }
      }
    }
  })

  it('wraps the tokens in @layer cascivo.theme under the data-theme selector', () => {
    const { css } = theme({ seed: '#0079bf', name: 'brand', mode: 'dark' })
    expect(css).toMatch(
      /@layer cascivo\.theme \{\n {2}\[data-theme='brand'\] \{\n {4}color-scheme: dark;/,
    )
    expect(css.match(/@layer /g)).toHaveLength(1)
  })

  it('carries the seed hue into the accent', () => {
    const blue = declarations(theme('#0079bf').css).get('--cascivo-color-accent')!
    const red = declarations(theme('#ff0000').css).get('--cascivo-color-accent')!
    expect(Number(blue.match(/([\d.]+)\)$/)![1])).toBeGreaterThan(220)
    expect(Number(red.match(/([\d.]+)\)$/)![1])).toBeLessThan(40)
  })

  it('normalises the seed and is deterministic', () => {
    expect(theme('0079BF')).toEqual(theme({ seed: '#0079bf' }))
    expect(theme('#fa0').seed).toBe('#ffaa00')
    expect(theme('#0079bf')).toMatchObject({ seed: '#0079bf', mode: 'light', name: 'custom' })
  })

  it('rejects a seed that is not hex and a name that is not kebab-case', () => {
    expect(() => theme('blue')).toThrow(/seed must be a hex colour/)
    expect(() => theme({ seed: '#000', name: "x'] { }" })).toThrow(/kebab-case/)
  })
})
