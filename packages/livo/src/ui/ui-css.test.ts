// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildUiCss, UI_UNITS } from '../../scripts/build-ui-css.ts'
import { c } from './classes.ts'
import type { Contract } from '../../../css/src/contract.ts'

const contract = JSON.parse(
  readFileSync(new URL('../../../css/contract.json', import.meta.url), 'utf8'),
) as Contract

describe('ui.css', () => {
  it('holds exactly the ten components’ units, layer order once and first', () => {
    const css = buildUiCss(contract)
    expect(css.startsWith('@layer')).toBe(true)
    expect(css.match(/^@layer [^{]*;/gm)).toHaveLength(1)
    for (const unit of UI_UNITS) expect(css).toContain(`cv-${unit}-`)
    expect(css).not.toContain('cv-accordion-')
    expect(css).toContain('cv-button')
    for (const [unit, map] of Object.entries(c))
      for (const cls of Object.values(map)) expect(css, `${unit}: ${cls}`).toContain(cls)
    expect(css.replace(/^@layer [^{]*;/m, '')).toMatch(/^\s*@layer cascivo\./)
  })
})
