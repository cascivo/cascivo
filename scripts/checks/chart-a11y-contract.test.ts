/**
 * Chart a11y contract — every chart exposes an accessible name and a text alternative.
 *
 * A chart is a picture; a screen-reader user gets nothing from the SVG alone. Two things
 * must be true of every `packages/charts/src/charts/<name>/<name>.tsx`:
 *
 * 1. **Accessible name** — a `ChartFrame` `title=` (renders `role="img"` + `aria-label`), or an
 *    explicit `aria-label` / `aria-labelledby`.
 * 2. **Text alternative** — a `<table>` with a `<caption>` carrying the data, OR an entry in
 *    `TEXT_ALT_ALLOWLIST` explaining where the values are exposed instead.
 *
 * It is a source scan (cheap, no DOM), so it checks that the mechanism is *present*, not that
 * it renders; the per-chart tests own rendering. An allowlist entry that no longer needs
 * its exemption fails, so the list only ever shrinks.
 *
 * Run: `pnpm meta:check`.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const CHARTS = join(fileURLToPath(new URL('../..', import.meta.url)), 'packages/charts/src/charts')

/** Charts with no `<table>`; the value is the reason the values are still reachable. */
export const TEXT_ALT_ALLOWLIST: Record<string, string> = {
  bullet: 'values are in the figure aria-label ("label: value v, target t")',
  kpi: 'the value, label and delta render as visible text',
  meter: 'role="meter" exposes aria-valuenow/min/max and a label',
  sparkline: 'inline decoration beside a visible number; ChartFrame tooltip lists the points',
}

const NAME = /\btitle=|aria-label=|aria-labelledby=|<title\b/
const TABLE_ALT = /<table\b[\s\S]*<caption\b/

const charts = readdirSync(CHARTS, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join(CHARTS, e.name, `${e.name}.tsx`)))
  .map((e) => ({
    name: e.name,
    source: readFileSync(join(CHARTS, e.name, `${e.name}.tsx`), 'utf8'),
  }))

describe('chart-a11y-contract', () => {
  it('finds the chart catalogue (guards against passing vacuously)', () => {
    assert.ok(charts.length >= 20, `only ${charts.length} charts found`)
  })

  for (const c of charts) {
    it(`${c.name}: has an accessible name`, () => {
      assert.match(c.source, NAME, `${c.name} exposes no title/aria-label`)
    })
    it(`${c.name}: has a text alternative or a justified allowlist entry`, () => {
      const has = TABLE_ALT.test(c.source)
      const allowed = c.name in TEXT_ALT_ALLOWLIST
      assert.ok(
        has || allowed,
        `${c.name}: add a <table><caption> data alternative, or allowlist it with a reason`,
      )
      assert.ok(
        !(has && allowed),
        `${c.name} now has a table alternative: remove it from TEXT_ALT_ALLOWLIST`,
      )
    })
  }

  it('allowlist names only real charts', () => {
    for (const n of Object.keys(TEXT_ALT_ALLOWLIST)) {
      assert.ok(
        charts.some((c) => c.name === n),
        `${n} in allowlist but no such chart`,
      )
    }
  })
})
