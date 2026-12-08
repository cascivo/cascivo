/**
 * `position-visibility: anchors-visible` is the deprecated spelling (K9). The current name is
 * `anchor-visible`, which not every engine parses yet, so both are written: the old one first
 * as the fallback an engine keeps when it drops the unknown second declaration.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const SHEETS = ['../tooltip/tooltip.module.css', '../hover-card/hover-card.module.css']

describe('position-visibility spelling', () => {
  for (const sheet of SHEETS) {
    it(`${sheet} writes anchor-visible after its anchors-visible fallback`, () => {
      const css = readFileSync(new URL(sheet, import.meta.url), 'utf8')
      expect(css).toMatch(
        /position-visibility:\s*anchors-visible;\s*position-visibility:\s*anchor-visible;/,
      )
    })
  }
})
