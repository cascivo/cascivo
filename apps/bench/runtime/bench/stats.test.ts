import { describe, expect, it } from 'vitest'
import { formatMs, median } from './stats.ts'

describe('median', () => {
  it('takes the middle sample of an odd count, regardless of order', () => {
    expect(median([30, 10, 20])).toBe(20)
  })

  it('averages the two middle samples of an even count', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5)
  })

  it('is undefined with no samples rather than 0', () => {
    expect(median([])).toBeUndefined()
  })

  it('does not reorder the caller array', () => {
    const samples = [3, 1, 2]
    median(samples)
    expect(samples).toEqual([3, 1, 2])
  })
})

describe('formatMs', () => {
  it('rounds to whole ms from 10ms and keeps one decimal below', () => {
    expect(formatMs(1234.6)).toBe('1235')
    expect(formatMs(8.04)).toBe('8.0')
    expect(formatMs(undefined)).toBe('—')
  })
})
