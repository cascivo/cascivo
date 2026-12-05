import { readFileSync } from 'node:fs'
import axe from 'axe-core'
import { describe, expect, it } from 'vitest'
import { AA_LARGE_TEXT, AA_TEXT } from '../shared/color.ts'
import spec from './spec.json' with { type: 'json' }
import { CATEGORIES } from './score.ts'

// spec.json is shared with crates/cascivo-blitz (include_str!), so drift here breaks the native
// audit's parity with this one. These tests pin what code cannot read from the file itself.
describe('spec.json', () => {
  it('lists the categories in weight order', () => {
    expect(spec.categories).toEqual(Object.keys(spec.weights))
    expect(CATEGORIES).toEqual(spec.categories)
  })

  it('maps every rule id rules.ts emits to a category, and nothing else', () => {
    const source = readFileSync(new URL('./rules.ts', import.meta.url), 'utf8')
    const emitted = new Set([...source.matchAll(/rule: '([^']+)'/g)].map((m) => m[1]))
    expect([...emitted].sort()).toEqual(Object.keys(spec.rules).sort())
    for (const category of Object.values(spec.rules)) expect(spec.categories).toContain(category)
  })

  it('holds the contrast thresholds color.ts uses', () => {
    expect(spec.contrast).toEqual({ aaText: AA_TEXT, aaLargeText: AA_LARGE_TEXT })
  })

  it('lists exactly the axe rules the check runs', () => {
    const ids = axe.getRules(spec.a11y.axeTags).map((r) => r.ruleId)
    expect([...spec.a11y.axeRules].sort()).toEqual(ids.sort())
    for (const id of [...Object.keys(spec.a11y.native), ...Object.keys(spec.a11y.covered)]) {
      expect(spec.a11y.axeRules).toContain(id)
    }
  })
})
