import { describe, expect, it } from 'vitest'
import { hexToRgb } from './color.ts'
import {
  loadTokens,
  nearestColor,
  nearestLength,
  onFourPxGrid,
  onLengthScale,
  parseTokens,
  scaleNames,
  staticScales,
} from './tokens.ts'

describe('tokens', () => {
  it('parseTokens keeps well-formed entries and drops the rest', () => {
    const ok = { name: '--cascivo-space-4', category: 'space', role: 'space-4', value: '1rem' }
    expect(
      parseTokens([
        ok,
        { ...ok, name: '../../etc' },
        { ...ok, value: 4 },
        null,
        'x',
        { name: '--cascivo-x' },
      ]),
    ).toEqual([ok])
    expect(() => parseTokens({})).toThrow(/not an array/)
  })

  it('reads the real manifest into the four scales', () => {
    const scales = staticScales(loadTokens())
    expect(scales.space.find((t) => t.name === '--cascivo-space-4')?.px).toBe(16)
    expect(scales.space.find((t) => t.name === '--cascivo-space-0')?.px).toBe(0)
    expect(scales.text.find((t) => t.name === '--cascivo-text-2xl')?.px).toBe(24)
    expect(scales.radius.find((t) => t.name === '--cascivo-radius-lg')?.px).toBe(8)
    expect(scales.color.length).toBeGreaterThan(50)
    // an alias has no literal value, so it is not a static step
    expect(scales.radius.some((t) => t.name === '--cascivo-radius-button')).toBe(false)
    const names = scaleNames(loadTokens())
    expect(names.radius).toContain('--cascivo-radius-button')
    expect(names.text.every((n) => n.startsWith('--cascivo-text-'))).toBe(true)
  })

  it('nearestLength picks the closest step, the smaller one on a tie', () => {
    const scale = [
      { name: 'a', px: 8 },
      { name: 'b', px: 12 },
      { name: 'c', px: 16 },
    ]
    expect(nearestLength(13, scale)?.name).toBe('b')
    expect(nearestLength(14, scale)?.name).toBe('b')
    expect(nearestLength(15, scale)?.name).toBe('c')
    expect(nearestLength(1, [])).toBeUndefined()
    expect(onLengthScale(12.4, scale)).toBe(true)
    expect(onLengthScale(13, scale)).toBe(false)
  })

  it('nearestColor reports the closest palette entry and its distance', () => {
    const palette = [
      { name: 'red', rgb: hexToRgb('#cc0000') },
      { name: 'blue', rgb: hexToRgb('#0044cc') },
    ]
    const hit = nearestColor(hexToRgb('#0044cd'), palette)
    expect(hit?.token.name).toBe('blue')
    expect(hit?.distance).toBeLessThan(0.02)
    expect(nearestColor(hexToRgb('#000'), [])).toBeUndefined()
  })

  it('onFourPxGrid accepts multiples of 4 with sub-pixel slack', () => {
    expect([0, 4, 16, 23.6, 24.4].every(onFourPxGrid)).toBe(true)
    expect([13, 10, 22].some(onFourPxGrid)).toBe(false)
  })
})
