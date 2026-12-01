import { describe, expect, it } from 'vitest'
import { BUDGET_BYTES, measureBudget } from './budget.ts'

describe('bundle budget', () => {
  it(`stays within ${BUDGET_BYTES} B gzip (facade + solid-js/web, upper bound)`, async () => {
    const bytes = await measureBudget()
    console.info(`livo budget: ${bytes} B gz of ${BUDGET_BYTES} B`)
    expect(bytes).toBeGreaterThan(5_000)
    expect(bytes).toBeLessThanOrEqual(BUDGET_BYTES)
  })
})
