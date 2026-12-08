import { describe, expect, it } from 'vitest'
import { levenshtein, suggestNames } from './suggest.js'

describe('levenshtein', () => {
  it('counts single edits', () => {
    expect(levenshtein('buton', 'button')).toBe(1)
    expect(levenshtein('button', 'button')).toBe(0)
    expect(levenshtein('kitten', 'sitting')).toBe(3)
    expect(levenshtein('', 'abc')).toBe(3)
  })
})

describe('suggestNames', () => {
  const names = ['button', 'badge', 'modal', 'layout/flex', 'date-picker', 'date-range-picker']

  it('suggests the nearest name for a typo', () => {
    expect(suggestNames('buton', names)).toEqual(['button'])
  })

  it('matches a namespaced entry by its bare suffix', () => {
    expect(suggestNames('flx', names)).toEqual(['layout/flex'])
  })

  it('is case-insensitive', () => {
    expect(suggestNames('MODLE', names)).toEqual(['modal'])
  })

  it('orders by distance and caps the count', () => {
    const out = suggestNames('date-pickr', names, 1)
    expect(out).toEqual(['date-picker'])
  })

  it('returns nothing when no name is close', () => {
    expect(suggestNames('spreadsheet', names)).toEqual([])
  })
})
