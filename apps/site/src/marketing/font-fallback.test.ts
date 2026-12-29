// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('./pages/cascivo-sans/font.css', () => ({}))
vi.mock('./font-faces/mono.css', () => ({}))
vi.mock('./font-faces/serif.css', () => ({}))
vi.mock('./font-faces/condensed.css', () => ({}))

const DIR = import.meta.dirname
const FONTS = join(DIR, '../../../../fonts')
const FAMILIES = [
  { id: 'sans', Name: 'Sans', sheet: 'pages/cascivo-sans/font.css' },
  { id: 'mono', Name: 'Mono', sheet: 'font-faces/mono.css' },
  { id: 'serif', Name: 'Serif', sheet: 'font-faces/serif.css' },
  { id: 'condensed', Name: 'Condensed', sheet: 'font-faces/condensed.css' },
]

// The hhea ascender, descender and line gap, in em, read straight from the sfnt table directory.
function hhea(path: string): number[] {
  const file = readFileSync(path)
  const table = (tag: string): number => {
    for (let i = 0; i < file.readUInt16BE(4); i++) {
      const entry = 12 + i * 16
      if (file.toString('latin1', entry, entry + 4) === tag) return file.readUInt32BE(entry + 8)
    }
    throw new Error(`${path} has no ${tag} table`)
  }
  const upm = file.readUInt16BE(table('head') + 18)
  return [4, 6, 8].map((at) => Math.abs(file.readInt16BE(table('hhea') + at)) / upm)
}

describe.each(FAMILIES)('Cascivo $Name fallback', ({ Name, sheet }) => {
  const faces = [...readFileSync(join(DIR, sheet), 'utf8').matchAll(/@font-face\s*\{([^}]*)\}/g)]
    .map(([, body = '']) => body)
    .filter((body) => body.includes(`'Cascivo ${Name} Fallback`))

  it('declares local faces whose overrides reproduce the committed font’s line box', () => {
    const want = hhea(
      join(FONTS, `cascivo-${Name.toLowerCase()}/fonts/Cascivo${Name}[opsz,wght].ttf`),
    )
    expect(faces.length).toBeGreaterThan(0)
    for (const face of faces) {
      expect(face).toContain('local(')
      expect(face).not.toContain('url(')
      const percent = (property: string): number =>
        Number(face.match(new RegExp(`${property}:\\s*([\\d.]+)%`))?.[1]) / 100
      const size = percent('size-adjust')
      for (const [i, property] of ['ascent', 'descent', 'line-gap'].entries()) {
        expect(percent(`${property}-override`) * size).toBeCloseTo(want[i] ?? Number.NaN, 3)
      }
    }
  })

  it('follows the real family in every site stack', () => {
    const css = ['poster.css', 'pages/cascivo-sans/font.css']
      .map((file) => readFileSync(join(DIR, file), 'utf8'))
      .join('\n')
      // @font-face bodies name one family and are not stacks.
      .replace(/@font-face\s*\{[^}]*\}/g, '')
    const uses = [...css.matchAll(new RegExp(`'Cascivo ${Name}',\\s*([^,;]+)`, 'g'))]
    expect(uses.length).toBeGreaterThan(0)
    for (const [, next] of uses) expect(next).toBe(`'Cascivo ${Name} Fallback'`)
  })

  if (Name === 'Serif' || Name === 'Condensed') {
    it('has an italic fallback', () => {
      expect(faces.some((face) => face.includes('font-style: italic'))).toBe(true)
    })
  }
})

describe('preload on choice', () => {
  const load = vi.fn((_font: string) => Promise.reject(new Error('offline')))
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load } })
  afterAll(() => {
    Reflect.deleteProperty(document, 'fonts')
  })

  it('loads each chosen family once, and nothing for the default', async () => {
    const { siteFont } = await import('./font-toggle')
    await vi.dynamicImportSettled()
    expect(load).not.toHaveBeenCalled()

    siteFont.value = 'sans'
    await vi.waitFor(() => expect(load).toHaveBeenCalledWith('1em "Cascivo Sans"'))
    siteFont.value = 'cascivo'
    siteFont.value = 'default'
    siteFont.value = 'serif'
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(4))
    await vi.dynamicImportSettled()
    expect(load.mock.calls.map(([font]) => font).sort()).toEqual(
      FAMILIES.map(({ Name }) => `1em "Cascivo ${Name}"`).sort(),
    )
  })
})
