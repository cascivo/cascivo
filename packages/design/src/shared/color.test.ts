import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  ensureContrast,
  fitGamut,
  formatOklch,
  hexToRgb,
  oklabDistance,
  oklchToDisplayRgb,
  oklchToSrgb,
  parseOklch,
  rgbToHex,
  srgbToOklch,
} from './color.ts'

describe('color', () => {
  it('contrast: black on white is 21:1, a colour on itself is 1:1', () => {
    expect(contrastRatio([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 5)
    expect(contrastRatio([0.2, 0.3, 0.4], [0.2, 0.3, 0.4])).toBe(1)
  })

  it('contrast: #767676 on white is the well-known 4.54:1', () => {
    expect(contrastRatio(hexToRgb('#767676'), hexToRgb('#fff'))).toBeCloseTo(4.54, 2)
  })

  it('hex round-trips, with and without the hash, in short form', () => {
    expect(rgbToHex(hexToRgb('#0079bf'))).toBe('#0079bf')
    expect(rgbToHex(hexToRgb('0079BF'))).toBe('#0079bf')
    expect(rgbToHex(hexToRgb('#fa0'))).toBe('#ffaa00')
    expect(() => hexToRgb('blue')).toThrow(/cannot parse/)
  })

  it('oklch round-trips through linear sRGB', () => {
    const lch = srgbToOklch(hexToRgb('#0079bf'))
    expect(rgbToHex(oklchToSrgb(lch.l, lch.c, lch.h))).toBe('#0079bf')
    expect(srgbToOklch([1, 1, 1])).toEqual({ l: expect.closeTo(1, 4), c: 0, h: 0 })
  })

  it('parses and formats oklch() values', () => {
    expect(rgbToHex(parseOklch('oklch(1 0 0)'))).toBe('#ffffff')
    expect(rgbToHex(parseOklch('oklch( 100% 0 0 / 50% )'))).toBe('#ffffff')
    expect(() => parseOklch('red')).toThrow(/cannot parse/)
    expect(formatOklch({ l: 0.52, c: 0.2, h: 250 })).toBe('oklch(0.52 0.2 250)')
    expect(formatOklch({ l: 0.12345, c: 0.10004, h: 29.96 })).toBe('oklch(0.123 0.1 30)')
  })

  it('oklabDistance is zero for equal colours and grows with difference', () => {
    const a = hexToRgb('#3366cc')
    expect(oklabDistance(a, a)).toBe(0)
    expect(oklabDistance(a, hexToRgb('#3366cd'))).toBeLessThan(0.01)
    expect(oklabDistance(a, hexToRgb('#cc3333'))).toBeGreaterThan(0.2)
  })

  it('fitGamut lowers chroma until the colour is displayable, keeping hue', () => {
    const fitted = fitGamut({ l: 0.9, c: 0.4, h: 250 })
    expect(fitted.c).toBeLessThan(0.4)
    expect(fitted.h).toBe(250)
    for (const v of oklchToSrgb(fitted.l, fitted.c, fitted.h)) {
      expect(v).toBeGreaterThanOrEqual(-1e-4)
      expect(v).toBeLessThanOrEqual(1 + 1e-4)
    }
    expect(fitGamut({ l: 0.5, c: 0.05, h: 250 })).toEqual({ l: 0.5, c: 0.05, h: 250 })
  })

  it('ensureContrast darkens on a light background and lightens on a dark one', () => {
    const white: [number, number, number] = [1, 1, 1]
    const dark = hexToRgb('#111111')
    const yellow = { l: 0.9, c: 0.18, h: 100 }
    const onWhite = ensureContrast(yellow, white)
    expect(onWhite.l).toBeLessThan(yellow.l)
    expect(contrastRatio(oklchToDisplayRgb(onWhite), white)).toBeGreaterThanOrEqual(4.5)
    const navy = { l: 0.25, c: 0.1, h: 260 }
    const onDark = ensureContrast(navy, dark)
    expect(onDark.l).toBeGreaterThan(navy.l)
    expect(contrastRatio(oklchToDisplayRgb(onDark), dark)).toBeGreaterThanOrEqual(4.5)
  })

  it('ensureContrast leaves a passing colour alone', () => {
    expect(ensureContrast({ l: 0.2, c: 0.02, h: 250 }, [1, 1, 1])).toEqual({
      l: 0.2,
      c: 0.02,
      h: 250,
    })
  })
})
