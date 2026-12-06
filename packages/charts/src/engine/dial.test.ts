import { describe, expect, it } from 'vitest'
import {
  arcStrokePath,
  dialPoint,
  dialTicks,
  interpolateAngle,
  normalizeDegrees,
  shortestAngleDelta,
  toDegrees,
  toRadians,
  unwrapAngle,
  valueToAngle,
} from './dial'

describe('angle helpers', () => {
  it('converts between degrees and radians', () => {
    expect(toRadians(180)).toBeCloseTo(Math.PI, 12)
    expect(toDegrees(Math.PI / 2)).toBeCloseTo(90, 12)
  })

  it('normalizes into [0, 360) without signed zero', () => {
    expect(normalizeDegrees(-90)).toBe(270)
    expect(normalizeDegrees(370)).toBe(10)
    expect(normalizeDegrees(360)).toBe(0)
    expect(Object.is(normalizeDegrees(-360), 0)).toBe(true)
  })

  it('takes the shortest path across north', () => {
    expect(shortestAngleDelta(359, 1)).toBe(2)
    expect(shortestAngleDelta(1, 359)).toBe(-2)
    expect(shortestAngleDelta(0, 180)).toBe(180)
    expect(shortestAngleDelta(90, 90)).toBe(0)
  })

  it('interpolates along the short arc', () => {
    expect(interpolateAngle(350, 10, 0.5)).toBeCloseTo(0, 9)
    expect(interpolateAngle(10, 350, 0.25)).toBeCloseTo(5, 9)
  })

  it('unwraps a heading onto a continuous rotation', () => {
    expect(unwrapAngle(359, 1)).toBe(361)
    expect(unwrapAngle(721, 359)).toBe(719)
  })

  it('maps a value onto a sweep', () => {
    expect(valueToAngle(50, 0, 100, -135, 270)).toBe(0)
    expect(valueToAngle(0, 0, 0, 10, 90)).toBe(10)
  })
})

describe('dialPoint', () => {
  it('uses 0 = up, clockwise, quantized', () => {
    expect(dialPoint(100, 100, 50, 0)).toEqual([100, 50])
    expect(dialPoint(100, 100, 50, 90)).toEqual([150, 100])
    const [x, y] = dialPoint(0, 0, 10, 33)
    for (const n of [x, y]) expect(String(n).split('.')[1]?.length ?? 0).toBeLessThanOrEqual(2)
  })
})

describe('arcStrokePath', () => {
  it('draws a small clockwise arc', () => {
    expect(arcStrokePath(0, 0, 10, 0, 90)).toBe('M0,-10A10,10,0,0,1,10,0')
  })
  it('wraps through north when end < start', () => {
    const d = arcStrokePath(0, 0, 10, 350, 10)
    expect(d).toMatch(/,0,0,1,/)
  })
  it('uses the large-arc flag past 180°', () => {
    expect(arcStrokePath(0, 0, 10, 0, 270)).toMatch(/,0,1,1,/)
  })
  it('splits a full circle and returns empty for zero span', () => {
    expect(arcStrokePath(0, 0, 10, 0, 360).match(/A/g)).toHaveLength(2)
    expect(arcStrokePath(0, 0, 10, 45, 45)).toBe('')
  })
})

describe('dialTicks', () => {
  it('drops the duplicate seam tick on a full circle', () => {
    const t = dialTicks({ min: 0, max: 360, majorStep: 90 })
    expect(t.map((x) => x.value)).toEqual([0, 90, 180, 270])
    expect(t.every((x) => x.major && x.label)).toBe(true)
  })

  it('keeps the end tick on a partial sweep and places angles', () => {
    const t = dialTicks({ min: 0, max: 100, majorStep: 50, start: -135, sweep: 270 })
    expect(t.map((x) => [x.value, x.angle])).toEqual([
      [0, -135],
      [50, 0],
      [100, 135],
    ])
  })

  it('interleaves minor ticks without float drift', () => {
    const t = dialTicks({ min: 0, max: 1, majorStep: 0.5, minorStep: 0.1, sweep: 180 })
    expect(t.map((x) => x.value)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1])
    expect(t.filter((x) => x.major).map((x) => x.value)).toEqual([0, 0.5, 1])
    expect(t.filter((x) => !x.major).every((x) => !x.label)).toBe(true)
  })

  it('thins labels that would collide', () => {
    // 30° apart on r=20 → ~10.5px; a 15px gap keeps every other label.
    const t = dialTicks({ min: 0, max: 360, majorStep: 30, radius: 20, minLabelGap: 15 })
    expect(t.filter((x) => x.label).map((x) => x.value)).toEqual([0, 60, 120, 180, 240, 300])
  })

  it('checks the seam of a full circle', () => {
    // 100° steps → majors at 0,100,200,300; 300→360 is only 60° from the first label.
    const t = dialTicks({ min: 0, max: 360, majorStep: 100, radius: 10, minLabelGap: 15 })
    expect(t.filter((x) => x.label).map((x) => x.value)).toEqual([0, 100, 200])
  })

  it('returns nothing for a degenerate domain', () => {
    expect(dialTicks({ min: 5, max: 5, majorStep: 1 })).toEqual([])
    expect(dialTicks({ min: 0, max: 5, majorStep: 0 })).toEqual([])
  })
})
