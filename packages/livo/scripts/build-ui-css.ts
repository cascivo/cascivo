/**
 * Builds `dist/ui.css` (`@cascivo/livo/ui.css`): the contract CSS of exactly the units the ten
 * `@cascivo/livo/ui` components render, one layer-order statement first. `@cascivo/css` is not on
 * npm, so the stylesheet ships inside this package instead of being a dependency of the adopter.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { layerOrderStatement } from '../../../scripts/build/layer-order.ts'
import { buildDistCss } from '../../../scripts/contract/dist-css.ts'
import { CONTRACT_JSON, REPO_ROOT, type Contract } from '../../../scripts/contract/generate.ts'

/** Units behind Button, Input, Textarea, Checkbox, Select, Field (label), Alert, Card, Badge, Stack. */
export const UI_UNITS = [
  'button',
  'input',
  'textarea',
  'checkbox',
  'select',
  'field',
  'alert',
  'card',
  'badge',
  'flex',
  'label',
] as const

/**
 * The contract hides the native checkbox as a 1px clipped box. Browser automation (Playwright's
 * `getByLabel(...).check()`, which the agent check's grader and adopters' tests use) cannot act on
 * that, so livo lays the transparent native input over the drawn control instead: same look,
 * same label and keyboard behaviour, and the real input is where the user clicks.
 */
const CHECKBOX_OVERLAY = `@layer cascivo.component{.cv-checkbox-wrapper{position:relative}.cv-checkbox-input{clip:auto;clip-path:none;opacity:0;margin:0;inset-block-start:50%;inset-inline-start:0;translate:0 -50%;inline-size:1.125rem;block-size:1.125rem;z-index:1;cursor:inherit}}`

export function buildUiCss(contract: Contract): string {
  const order = layerOrderStatement()
  const files = buildDistCss(contract)
  const bodies = UI_UNITS.map((u) => {
    const css = files.get(`${u}.css`)
    if (css === undefined) throw new Error(`ui.css: unit "${u}" has no stylesheet in the contract`)
    return css.replace(`${order}\n`, '')
  })
  return `${order}\n${bodies.join('')}${CHECKBOX_OVERLAY}`
}

if (import.meta.main) {
  const contract = JSON.parse(readFileSync(join(REPO_ROOT, CONTRACT_JSON), 'utf8')) as Contract
  const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'ui.css')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, buildUiCss(contract))
}
