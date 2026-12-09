import { describe, expect, it } from 'vitest'
import { graphFromGuideSources } from '../guides'

const SOURCE = ['# Guide', '', 'See [path A](#path-a).', '', '## Path A', '', 'Text.', ''].join(
  '\n',
)

describe('guide graph line endings', () => {
  // Regression: a CRLF checkout (Windows, core.autocrlf) gave Sheaf zero headings, so the
  // in-page link above failed the site build and the AT sweep's NVDA job published nothing.
  it('finds the same headings in a CRLF source as in an LF one', () => {
    const headings = (source: string) =>
      graphFromGuideSources([{ path: 'GUIDE.md', source }]).pages[0]?.headings.map((h) => h.text)
    const lf = headings(SOURCE)
    expect(lf).toContain('Path A')
    expect(headings(SOURCE.replace(/\n/g, '\r\n'))).toEqual(lf)
  })
})
