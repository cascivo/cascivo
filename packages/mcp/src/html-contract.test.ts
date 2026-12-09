import { describe, expect, it } from 'vitest'
import { ELEMENTS as SOURCE } from '../../elements/src/manifest.ts'
import { ELEMENTS } from './elements.generated.js'
import { htmlContract, loadContract } from './html-contract.js'

describe('elements.generated.ts', () => {
  it('matches packages/elements/src/manifest.ts (run `node packages/mcp/scripts/elements.ts`)', () => {
    expect(ELEMENTS.map((e) => e.tag)).toEqual(SOURCE.map((e) => e.tag))
    for (const [i, source] of SOURCE.entries()) {
      const generated = ELEMENTS[i]
      expect(generated?.description).toBe(source.description)
      expect(generated?.formAssociated).toBe(source.formAssociated)
      expect(generated?.attributes).toEqual(
        source.attributes.map(([name, type, description]) => ({ name, type, description })),
      )
      expect(generated?.events).toEqual(
        source.events.map(([name, description]) => ({ name, description })),
      )
    }
  })

  it('maps every element that enhances a component to a contract unit', () => {
    const contract = loadContract()
    for (const element of ELEMENTS) {
      if (element.unit) expect(contract?.units[element.unit], element.tag).toBeDefined()
    }
    expect(ELEMENTS.find((e) => e.tag === 'cv-dialog')?.unit).toBe('modal')
  })
})

describe('htmlContract', () => {
  const contract = loadContract()

  it('returns the contract classes of a static unit, with no element', () => {
    const out = htmlContract('Button', contract)
    expect(out).toMatchObject({ name: 'Button', unit: 'button', alias: 'cv-button' })
    expect(out?.classes).toMatchObject({ button: 'cv-button-button' })
    expect(out?.element).toBeUndefined()
  })

  it('adds the custom element when one enhances the unit', () => {
    const out = htmlContract('Combobox', contract)
    expect(out?.element?.tag).toBe('cv-combobox')
    expect(out?.element?.attributes.map((a) => a.name)).toContain('value')
    expect(out?.element?.events.map((e) => e.name)).toContain('cv-value-change')
  })

  it('returns undefined for a unit with neither', () => {
    expect(htmlContract('LineChart', contract)).toBeUndefined()
  })
})
