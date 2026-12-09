import { describe, expect, it } from 'vitest'
// @ts-expect-error -- plain .mjs CI script, no declarations
import { mergeAtResults } from '../../apps/storybook/scripts/at-merge.mjs'

const base = {
  generatedAt: '2026-10-10',
  stacks: [{ id: 'nvda-chrome' }, { id: 'voiceover-safari' }],
  components: [
    { name: 'Button', results: { 'nvda-chrome': 'pass', 'voiceover-safari': 'partial' } },
    { name: 'Tabs', results: { 'nvda-chrome': 'partial', 'voiceover-safari': 'partial' } },
  ],
}

const column = (stack: string, grades: Record<string, string>) => ({
  components: Object.entries(grades).map(([name, status]) => ({
    name,
    results: { [stack]: status },
  })),
})

const nvda = column('nvda-chrome', { Button: 'pass', Tabs: 'partial' })
const voiceover = column('voiceover-safari', { Button: 'partial', Tabs: 'partial' })

describe('mergeAtResults', () => {
  // Regression: unchanged grades restamped generatedAt nightly, keeping a date-only PR open.
  it('leaves the file untouched when no grade changed', () => {
    const result = mergeAtResults(base, [nvda, voiceover], '2026-12-07')
    expect(result.changed).toBe(false)
    expect(result.doc).toBe(base)
  })

  it('stamps the date when a full run changes a grade', () => {
    const vo = column('voiceover-safari', { Button: 'pass', Tabs: 'partial' })
    const result = mergeAtResults(base, [nvda, vo], '2026-12-07')
    expect(result.doc.generatedAt).toBe('2026-12-07')
    expect(result.doc.components[0].results['voiceover-safari']).toBe('pass')
  })

  // Regression: with NVDA failing, its old column was republished under the new date.
  it('keeps the last full-run date when a stack produced nothing', () => {
    const vo = column('voiceover-safari', { Button: 'pass', Tabs: 'partial' })
    const result = mergeAtResults(base, [vo], '2026-12-07')
    expect(result.missing).toEqual(['nvda-chrome'])
    expect(result.doc.generatedAt).toBe('2026-10-10')
    expect(result.doc.components[0].results).toEqual({
      'nvda-chrome': 'pass',
      'voiceover-safari': 'pass',
    })
  })

  it('stamps the first results even from a partial run', () => {
    const fresh = {
      ...base,
      generatedAt: null,
      components: base.components.map((c) => ({ ...c, results: {} })),
    }
    expect(mergeAtResults(fresh, [voiceover], '2026-12-07').doc.generatedAt).toBe('2026-12-07')
  })

  it('refuses a merge with no results at all', () => {
    expect(mergeAtResults(base, [{ components: [] }], '2026-12-07').error).toMatch(/refusing/)
  })
})
