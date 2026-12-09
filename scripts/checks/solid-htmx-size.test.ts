/**
 * The solid-htmx example's stylesheet stays per-unit (sprint 2026-12 round 2, N6).
 *
 * The example used to import `@cascivo/css/cascivo.css` (every unit): 55.6 KB gzip for a page
 * that uses a handful of units. It now imports one file per unit and the README documents that
 * recipe with the measured 15.3 KB. Nothing else measures the built CSS, so a convenience
 * import of the whole bundle would quietly undo it while the docs kept promising the saving.
 *
 * Requires a prior build of `@cascivo/example-solid-htmx` (`dist/island.css`).
 */
import { strict as assert } from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const CSS = join(ROOT, 'apps/examples/solid-htmx/dist/island.css')

/** The plan's target; the measured size sits well under it, so a few new units still fit. */
const BUDGET_GZIP = 25 * 1024

describe('solid-htmx per-unit CSS budget', () => {
  it('dist/island.css is built', () => {
    assert.ok(existsSync(CSS), `missing ${CSS}: build the example first (pnpm build)`)
  })

  it(`dist/island.css is at most ${BUDGET_GZIP / 1024} KB gzip`, () => {
    const gz = gzipSync(readFileSync(CSS)).length
    console.log(`island.css: ${(gz / 1024).toFixed(1)} KB gzip (budget ${BUDGET_GZIP / 1024} KB)`)
    assert.ok(
      gz <= BUDGET_GZIP,
      `island.css is ${(gz / 1024).toFixed(1)} KB gzip, over ${BUDGET_GZIP / 1024} KB: ` +
        'import per-unit CSS (@cascivo/css/<unit>.css), not cascivo.css',
    )
  })
})
