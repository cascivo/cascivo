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

export function buildUiCss(contract: Contract): string {
  const order = layerOrderStatement()
  const files = buildDistCss(contract)
  const bodies = UI_UNITS.map((u) => {
    const css = files.get(`${u}.css`)
    if (css === undefined) throw new Error(`ui.css: unit "${u}" has no stylesheet in the contract`)
    return css.replace(`${order}\n`, '')
  })
  return `${order}\n${bodies.join('')}`
}

if (import.meta.main) {
  const contract = JSON.parse(readFileSync(join(REPO_ROOT, CONTRACT_JSON), 'utf8')) as Contract
  const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'ui.css')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, buildUiCss(contract))
}
