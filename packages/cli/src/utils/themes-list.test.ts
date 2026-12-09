import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { THEMES } from './config.js'

const THEMES_SRC = fileURLToPath(new URL('../../../themes/src/', import.meta.url))

/** Every `data-theme` value @cascivo/themes actually styles. */
function shippedThemeNames(): Set<string> {
  const names = new Set<string>()
  for (const file of readdirSync(THEMES_SRC).filter((f) => f.endsWith('.css'))) {
    const css = readFileSync(`${THEMES_SRC}${file}`, 'utf8')
    for (const m of css.matchAll(/\[data-theme=['"]([a-z0-9-]+)['"]\]/g)) {
      if (m[1]) names.add(m[1])
    }
  }
  return names
}

// THEMES stays a static tuple so `ThemeName` keeps literal types; this guard is
// what keeps it honest. `night` shipped without being added, so `theme add
// night` and `init --theme night` rejected a documented theme.
describe('THEMES', () => {
  it('equals the set of data-theme values @cascivo/themes ships', () => {
    expect([...THEMES].sort()).toEqual([...shippedThemeNames()].sort())
  })

  it('has no duplicates', () => {
    expect(new Set(THEMES).size).toBe(THEMES.length)
  })
})
