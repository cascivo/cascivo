import { describe, expect, it } from 'vitest'
import type { InPageResult } from '../shared/inpage.ts'
import { loadTokens, staticScales } from '../shared/tokens.ts'
import { DIGEST_MAX_LINES, digest } from './digest.ts'
import { LONG_EDGE, defaultPath, fit } from './capture.ts'

const page = (over: Partial<InPageResult> = {}): InPageResult => ({
  title: 'Pricing',
  viewport: { width: 1280, height: 800 },
  page: { width: 1280, height: 2400 },
  overflow: null,
  targets: [],
  elements: [],
  truncated: false,
  headings: [],
  landmarks: [],
  scales: { space: [], text: [], radius: [], color: [] },
  ...over,
})

const FALLBACK = staticScales(loadTokens())

describe('see', () => {
  it('fit keeps the long edge at or under 1280 and never upscales', () => {
    expect(fit(1280, 800)).toEqual({ width: 1280, height: 800 })
    expect(fit(1280, 1600)).toEqual({ width: 1024, height: 1280 })
    expect(fit(390, 1600)).toEqual({ width: 312, height: 1280 })
    expect(fit(390, 600)).toEqual({ width: 390, height: 600 })
    expect(Math.max(...Object.values(fit(1920, 1601)))).toBeLessThanOrEqual(LONG_EDGE)
  })

  it('defaultPath is stable per page and width', () => {
    expect(defaultPath('https://a.test', 390)).toBe(defaultPath('https://a.test', 390))
    expect(defaultPath('https://a.test', 390)).not.toBe(defaultPath('https://a.test', 1280))
    expect(defaultPath('https://a.test', 390)).toMatch(/see-[0-9a-f]{12}\.png$/)
  })

  it('digest lists landmarks with boxes, the heading outline and off-scale values', () => {
    const text = digest(
      page({
        landmarks: [
          { role: 'banner', label: '', selector: 'header', box: { x: 0, y: 0, w: 1280, h: 64 } },
          {
            role: 'navigation',
            label: 'Main',
            selector: 'nav',
            box: { x: 0, y: 0, w: 400, h: 64 },
          },
        ],
        headings: [
          { level: 1, text: 'Pricing', selector: 'h1' },
          { level: 2, text: 'Plans', selector: 'h2' },
        ],
        elements: [
          {
            selector: 'div',
            tag: 'div',
            box: { x: 0, y: 0, w: 10, h: 10 },
            text: 0,
            fontSize: 16,
            fluidFont: false,
            bold: false,
            color: null,
            solidColor: true,
            bg: null,
            ownBg: null,
            spacing: [{ kind: 'padding', px: 13 }],
            radius: 0,
            lineCh: 0,
            lines: 0,
            uppercase: false,
          },
        ],
      }),
      FALLBACK,
    )
    expect(text.split('\n')).toEqual([
      'Pricing — viewport 1280×800, page 1280×2400',
      'landmarks (x,y w×h):',
      '  banner 0,0 1280×64',
      '  navigation "Main" 0,0 400×64',
      'headings:',
      '  h1 Pricing',
      '    h2 Plans',
      'off-scale (4px grid):',
      '  padding 13px is off the 4px grid → use 12px or 16px',
    ])
  })

  it('digest says "none" for empty sections and never exceeds 40 lines', () => {
    expect(digest(page(), FALLBACK)).toContain('landmarks (x,y w×h): none\nheadings: none')
    const big = page({
      landmarks: Array.from({ length: 30 }, (_, i) => ({
        role: 'region',
        label: `r${i}`,
        selector: 's',
        box: { x: 0, y: i, w: 1, h: 1 },
      })),
      headings: Array.from({ length: 60 }, (_, i) => ({ level: 2, text: `h${i}`, selector: 'h2' })),
    })
    const lines = digest(big, FALLBACK).split('\n')
    expect(lines.length).toBeLessThanOrEqual(DIGEST_MAX_LINES)
    expect(lines).toContain('  … 20 more')
    expect(lines).toContain('  … 44 more')
  })
})
