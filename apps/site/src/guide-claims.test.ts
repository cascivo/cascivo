/**
 * Keeps the counts the guides and READMEs state tied to the files they come from, so a new unit or
 * element fails here instead of leaving a stale number in prose.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ELEMENTS } from '../../../packages/elements/src/manifest.ts'
import { renderTable } from '../../../packages/elements/scripts/readme-table.ts'

const ROOT = resolve(import.meta.dirname, '../../..')
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf8')

interface Contract {
  units: Record<string, { tier: string }>
}

function isContract(v: unknown): v is Contract {
  return typeof v === 'object' && v !== null && 'units' in v && typeof v.units === 'object'
}

const parsed: unknown = JSON.parse(read('packages/css/contract.json'))
const units = isContract(parsed) ? parsed.units : {}
const tierCount = (tier: string) => Object.values(units).filter((u) => u.tier === tier).length

// An element's module name is not always its unit's name; `theme` has no unit.
const UNIT_OF: Record<string, string> = { dialog: 'modal', toaster: 'toast' }

describe('CONTRACT.md scope', () => {
  const doc = read('docs/CONTRACT.md')
  it('states the unit and tier counts of contract.json', () => {
    expect(doc).toContain(`**${Object.keys(units).length} units**`)
    for (const tier of ['static', 'native', 'behaviour']) {
      expect(doc).toContain(`| \`${tier}\` | ${tierCount(tier)} |`)
    }
  })
  it('states how many behaviour units have an element', () => {
    const covered = ELEMENTS.filter(
      (e) => units[UNIT_OF[e.module] ?? e.module]?.tier === 'behaviour',
    ).length
    expect(doc).toContain(`for ${covered} of them`)
    expect(read('packages/elements/readme.body.md')).toContain(
      `${covered} of the contract's ${tierCount('behaviour')} \`behaviour\` units`,
    )
  })
})

describe('@cascivo/elements README', () => {
  it('lists every element from the manifest', () => {
    const body = read('packages/elements/readme.body.md')
    expect(body).toContain(renderTable())
    expect(body).toContain(`There are ${ELEMENTS.length} elements`)
  })
  it('names every element in the package description', () => {
    const pkg = read('packages/elements/package.json')
    for (const e of ELEMENTS) expect(pkg).toContain(e.tag)
  })
})
