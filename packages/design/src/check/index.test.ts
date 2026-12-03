import { describe, expect, it } from 'vitest'
import { PLAYWRIGHT_MISSING, resolveTarget } from '../shared/browser.ts'
import { hexToRgb } from '../shared/color.ts'
import type { ElementSample, InPageResult } from '../shared/inpage.ts'
import { parseDesignMd } from './declared.ts'
import { evaluate } from './evaluate.ts'
import { formatCheck, formatFinding } from './format.ts'
import {
  axeRule,
  contrastRule,
  group,
  hierarchyRule,
  overflowRule,
  parseAxe,
  targetRule,
  tokenRule,
} from './rules.ts'
import { PENALTY, RULE_CAP, WEIGHTS, score } from './score.ts'
import type { Finding, RawFinding } from './types.ts'

const el = (over: Partial<ElementSample> = {}): ElementSample => ({
  selector: 'p',
  tag: 'p',
  box: { x: 0, y: 0, w: 600, h: 24 },
  text: 0,
  fontSize: 16,
  fluidFont: false,
  bold: false,
  color: null,
  solidColor: true,
  bg: null,
  ownBg: null,
  spacing: [],
  radius: 0,
  lineCh: 0,
  lines: 0,
  uppercase: false,
  ...over,
})

const finding = (over: Partial<Finding> = {}): Finding => ({
  rule: 'contrast',
  category: 'contrast',
  level: 'error',
  message: 'm',
  fix: 'f',
  count: 1,
  selectors: [],
  ...over,
})

const SPACE = [0, 4, 8, 12, 16, 24].map((px) => ({ name: `--cascivo-space-${px / 4}`, px }))
const SCALES = {
  space: SPACE,
  text: [14, 16, 20].map((px) => ({ name: `--cascivo-text-${px}`, px })),
  radius: [4, 6, 8].map((px) => ({ name: `--cascivo-radius-${px}`, px })),
  color: [
    { name: '--cascivo-gray-900', rgb: hexToRgb('#111827') },
    { name: '--cascivo-color-text', rgb: hexToRgb('#111827') },
    { name: '--cascivo-color-background', rgb: hexToRgb('#ffffff') },
  ],
}

describe('score', () => {
  it('is 100 everywhere with no findings', () => {
    const s = score([])
    expect(s.total).toBe(100)
    expect(Object.values(s.categories).every((v) => v === 100)).toBe(true)
  })

  it('takes the penalty per occurrence from the finding’s own category only', () => {
    const s = score([finding({ count: 2 })])
    expect(s.categories.contrast).toBe(100 - 2 * PENALTY.error)
    expect(s.categories.mobile).toBe(100)
    const sum = Object.values(WEIGHTS).reduce((a, b) => a + b, 0)
    expect(s.total).toBe(Math.round(100 - (2 * PENALTY.error * WEIGHTS.contrast) / sum))
  })

  it('caps what one rule can cost, and never goes below zero', () => {
    expect(score([finding({ count: 500, level: 'warn' })]).categories.contrast).toBe(100 - RULE_CAP)
    const many = ['a', 'b', 'c', 'd'].map((rule) => finding({ rule, count: 99 }))
    expect(score(many).categories.contrast).toBe(0)
  })

  it('counts two fixes of one rule against the same cap', () => {
    const s = score([finding({ fix: 'a', count: 99 }), finding({ fix: 'b', count: 99 })])
    expect(s.categories.contrast).toBe(100 - RULE_CAP)
  })
})

describe('group', () => {
  const raw = (over: Partial<RawFinding>): RawFinding => ({
    rule: 'token/spacing',
    category: 'tokens',
    level: 'warn',
    message: 'm',
    fix: 'var(--cascivo-space-3) (12px)',
    ...over,
  })

  it('merges same rule + fix, keeping every selector once', () => {
    const [g, ...rest] = group([
      raw({ selector: 'a' }),
      raw({ selector: 'b' }),
      raw({ selector: 'a' }),
    ])
    expect(rest).toEqual([])
    expect(g).toMatchObject({ count: 3, selector: 'a', selectors: ['a', 'b'] })
  })

  it('orders errors first, then category, then count', () => {
    const out = group([
      raw({ fix: 'x' }),
      raw({ fix: 'y' }),
      raw({ fix: 'y' }),
      raw({ rule: 'hierarchy/h1', category: 'hierarchy', level: 'error', fix: 'h' }),
      raw({ rule: 'overflow', category: 'mobile', level: 'warn', fix: 'o' }),
    ])
    expect(out.map((f) => f.fix)).toEqual(['h', 'o', 'y', 'x'])
  })
})

describe('format', () => {
  it('prints level, rule, selector, count, message and fix on one line', () => {
    expect(formatFinding(finding({ selector: 'main > p', count: 3 }))).toBe(
      'error contrast main > p ×3 — m → f',
    )
    expect(formatFinding(finding())).toBe('error contrast — m → f')
  })

  it('puts the score first and caps the list', () => {
    const findings = Array.from({ length: 5 }, (_, i) => finding({ fix: `f${i}`, level: 'warn' }))
    const text = formatCheck({ target: 't', score: score(findings), findings }, 2)
    const lines = text.split('\n')
    expect(lines[0]).toMatch(
      /^score \d+\/100 — mobile 100 · a11y 100 · contrast \d+ · tokens 100 · hierarchy 100 — 0 errors, 5 warnings$/,
    )
    expect(lines).toHaveLength(4)
    expect(lines[3]).toBe('… 3 more (raise --max, or --json for all)')
    expect(formatCheck({ target: 't', score: score([]), findings: [] })).not.toContain('\n')
  })

  it('clips a long selector', () => {
    expect(formatFinding(finding({ selector: 'x'.repeat(80) }))).toContain(`${'x'.repeat(47)}… —`)
  })
})

describe('rules', () => {
  it('overflow: one error per offender, naming the widths', () => {
    const out = overflowRule([
      { width: 320, innerWidth: 320, scrollWidth: 400, offenders: ['table'] },
      { width: 360, innerWidth: 360, scrollWidth: 400, offenders: ['table'] },
      { width: 414, innerWidth: 414, scrollWidth: 414, offenders: [] },
    ])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ rule: 'overflow', level: 'error', selector: 'table' })
    expect(out[0]!.message).toBe('scrolls sideways at 320/360px (80px too wide at 320px)')
    expect(
      overflowRule([{ width: 320, innerWidth: 320, scrollWidth: 320, offenders: [] }]),
    ).toEqual([])
  })

  it('touch-target: warns under 44px, errors under 24px, skips inline links', () => {
    const t = (width: number, height: number, inline = false) => ({
      selector: 'a',
      text: '',
      width,
      height,
      inline,
    })
    expect(targetRule([t(44, 44), t(200, 43.6), t(20, 20, true)])).toEqual([])
    expect(targetRule([t(120, 32)])[0]).toMatchObject({ level: 'warn', category: 'mobile' })
    expect(targetRule([t(16, 16)])[0]).toMatchObject({ level: 'error' })
  })

  it('axe: maps impact to level and takes the first concrete fix line', () => {
    const payload = {
      violations: [
        {
          id: 'image-alt',
          impact: 'critical',
          help: 'Images must have alternative text',
          nodes: [
            {
              target: ['img.hero'],
              failureSummary: 'Fix any of the following:\n  Element does not have an alt attribute',
            },
          ],
        },
        { id: 'region', impact: 'moderate', help: 'Content in landmarks', nodes: [] },
        { nope: true },
      ],
    }
    expect(axeRule(parseAxe(payload))).toEqual([
      {
        rule: 'axe/image-alt',
        category: 'a11y',
        level: 'error',
        message: 'Images must have alternative text',
        fix: 'Element does not have an alt attribute',
        selector: 'img.hero',
      },
      {
        rule: 'axe/region',
        category: 'a11y',
        level: 'warn',
        message: 'Content in landmarks',
        fix: 'Content in landmarks',
      },
    ])
    expect(parseAxe(null)).toEqual([])
    expect(parseAxe({ violations: 'x' })).toEqual([])
  })

  it('contrast: flags low ratios, honours large text, skips image backgrounds', () => {
    const grey = el({ text: 10, color: [153, 153, 153], bg: [255, 255, 255] })
    const [f] = contrastRule([grey], [])
    expect(f).toMatchObject({ rule: 'contrast', level: 'error' })
    expect(f!.message).toBe('2.85:1, needs 4.5:1 (#999999 on #ffffff)')
    expect(f!.fix).toMatch(/^color: #[0-9a-f]{6} or stronger$/)
    // 3.54:1 passes at 24px (needs 3:1) and fails at 16px
    const mid = {
      text: 10,
      color: [133, 133, 133] as [number, number, number],
      bg: [255, 255, 255] as [number, number, number],
    }
    expect(contrastRule([el({ ...mid, fontSize: 24 })], [])).toEqual([])
    expect(contrastRule([el({ ...mid, fontSize: 16 })], [])).toHaveLength(1)
    expect(contrastRule([el({ text: 10, color: [153, 153, 153], bg: null })], [])).toEqual([])
  })

  it('contrast: on a cascivo page the fix is a semantic token that reads', () => {
    const grey = el({ text: 10, color: [153, 153, 153], bg: [255, 255, 255] })
    expect(contrastRule([grey], SCALES.color)[0]!.fix).toBe('color: var(--cascivo-color-text)')
  })

  it('tokens (cascivo): suggests the nearest token for spacing, type, radius and colour', () => {
    const out = tokenRule(
      [
        el({
          text: 5,
          fontSize: 15,
          radius: 5,
          color: [40, 50, 80],
          ownBg: [255, 255, 255],
          spacing: [
            { kind: 'padding', px: 13 },
            { kind: 'padding', px: 16 },
            { kind: 'margin', px: 1 },
          ],
        }),
      ],
      SCALES,
      true,
    )
    expect(out.map((f) => [f.rule, f.fix])).toEqual([
      ['token/spacing', 'var(--cascivo-space-3) (12px)'],
      ['token/font-size', 'var(--cascivo-text-14) (14px)'],
      ['token/radius', 'var(--cascivo-radius-4) (4px)'],
      ['token/color', 'var(--cascivo-color-text)'],
    ])
    expect(out[0]!.message).toBe('padding 13px is off the spacing scale')
  })

  it('tokens (other page): 4px grid and a colour budget, no token names', () => {
    const many = Array.from({ length: 13 }, (_, i) =>
      el({ ownBg: [i * 10, 0, 0], spacing: i === 0 ? [{ kind: 'gap', px: 13 }] : [] }),
    )
    expect(tokenRule(many, SCALES, false).map((f) => [f.rule, f.message, f.fix])).toEqual([
      ['scale/spacing', 'gap 13px is off the 4px grid', 'use 12px or 16px'],
      ['scale/colors', '13 distinct colours', expect.stringContaining('keep to 12')],
    ])
  })

  it('tokens: a translucent text colour is not held to the palette', () => {
    const faded = el({ text: 5, color: [120, 120, 120], solidColor: false })
    expect(tokenRule([faded], { ...SCALES, text: [] }, true)).toEqual([])
  })

  it('hierarchy: h1 count, heading order, body size, line length, size count', () => {
    const h = (level: number, selector = `h${level}`) => ({ level, text: 't', selector })
    expect(hierarchyRule([], []).map((f) => [f.rule, f.level])).toEqual([['hierarchy/h1', 'error']])
    expect(
      hierarchyRule([h(1), h(1, 'b'), h(3)], []).map((f) => [f.rule, f.level, f.selector]),
    ).toEqual([
      ['hierarchy/h1', 'warn', 'b'],
      ['hierarchy/heading-order', 'warn', 'h3'],
    ])
    const out = hierarchyRule(
      [h(1)],
      [
        el({ text: 200, fontSize: 13, lineCh: 120, lines: 3 }),
        el({ text: 10, fontSize: 12 }), // a caption: short text may be small
        el({ text: 45, fontSize: 12, uppercase: true }), // an uppercase label is not running text
        el({ text: 200, fontSize: 16, lineCh: 120, lines: 1 }), // one line: nothing wraps
        ...[18, 20, 24, 30, 36].map((fontSize) => el({ tag: 'span', text: 3, fontSize })),
      ],
    )
    expect(out.map((f) => f.rule)).toEqual([
      'hierarchy/body-text',
      'hierarchy/line-length',
      'hierarchy/font-sizes',
    ])
    expect(out[2]!.message).toBe('8 font sizes (12, 13, 16, 18, 20, 24, 30, 36px)')
  })
})

describe('evaluate', () => {
  const page = (over: Partial<InPageResult> = {}): InPageResult => ({
    title: '',
    viewport: { width: 1280, height: 800 },
    page: { width: 1280, height: 800 },
    overflow: null,
    targets: [],
    elements: [],
    truncated: false,
    headings: [{ level: 1, text: 'Title', selector: 'h1' }],
    landmarks: [],
    scales: { space: [], text: [], radius: [], color: [] },
    declared: { space: [], text: [], radius: [], color: [] },
    ...over,
  })

  it('a clean page scores 100 with no findings', () => {
    const r = evaluate({ desktop: page(), overflow: [], targets: [], axe: { violations: [] } })
    expect(r).toEqual({ cascivo: false, score: score([]), findings: [] })
  })

  it('detects cascivo from resolved tokens and matches against them', () => {
    const r = evaluate({
      desktop: page({
        scales: { space: SPACE, text: [], radius: [], color: [] },
        elements: [el({ spacing: [{ kind: 'padding', px: 13 }] })],
      }),
      overflow: [],
      targets: [],
      axe: null,
    })
    expect(r.cascivo).toBe(true)
    expect(r.findings.map((f) => f.rule)).toEqual(['token/spacing'])
    // the only measured spacing value is off-scale: the whole rule's share
    expect(r.score.categories.tokens).toBe(100 - RULE_CAP)
  })
})

describe('declared tokens', () => {
  const NONE = { space: [], text: [], radius: [], color: [] }
  const teal = { name: 'colors.accent', rgb: hexToRgb('#0f766e') }
  const offScale = el({
    text: 4,
    fontSize: 19,
    radius: 5,
    color: [15, 118, 110],
    spacing: [{ kind: 'padding', px: 13 }],
  })

  it('parses colours, spacing, radii and font sizes from DESIGN.md front matter', () => {
    const md = [
      '---',
      'version: alpha',
      'name: "x"',
      'colors:',
      '  accent: "#0f766e"',
      "  ink: 'oklch(0.2 0 0)'",
      '  bare: teal # a comment',
      'typography:',
      '  display:',
      '    fontFamily: "Fraunces"',
      '    fontSize: "3.5rem"',
      'rounded:',
      '  md: "5px"',
      'spacing:',
      '  "13": "13px"',
      'motion:',
      '  fast:',
      '    duration: "100ms"',
      '---',
      'colors:',
      '  not-front-matter: "#fff"',
    ].join('\n')
    expect(parseDesignMd(md)).toEqual({
      color: [
        { name: 'colors.accent', value: '#0f766e' },
        { name: 'colors.ink', value: 'oklch(0.2 0 0)' },
        { name: 'colors.bare', value: 'teal' },
      ],
      space: [{ name: 'spacing.13', value: '13px' }],
      text: [{ name: 'typography.display.fontSize', value: '3.5rem' }],
      radius: [{ name: 'rounded.md', value: '5px' }],
    })
  })

  it('declares nothing for a file without front matter, an open block or a huge value', () => {
    expect(parseDesignMd('# Design\n\ncolors:\n  a: "#fff"')).toEqual(NONE)
    expect(parseDesignMd('---\ncolors:\n  a: "#fff"\n')).toEqual(NONE)
    expect(parseDesignMd(`---\ncolors:\n  a: "${'f'.repeat(500)}"\n---`)).toEqual(NONE)
  })

  it('cascivo page: a declared value is on-scale, an undeclared one still is not', () => {
    expect(tokenRule([offScale], SCALES, true).map((f) => f.rule)).toEqual([
      'token/spacing',
      'token/font-size',
      'token/radius',
      'token/color',
    ])
    const declared = {
      space: [{ name: 'spacing.13', px: 13 }],
      text: [{ name: 'typography.display.fontSize', px: 19 }],
      radius: [{ name: 'rounded.md', px: 5 }],
      color: [teal],
    }
    expect(tokenRule([offScale], SCALES, true, declared)).toEqual([])
    expect(
      tokenRule([el({ color: [200, 30, 30] })], SCALES, true, declared).map((f) => f.rule),
    ).toEqual(['token/color'])
  })

  it('other page: declared lengths pass the 4px grid, declared colours are off the budget', () => {
    const many = Array.from({ length: 13 }, (_, i) =>
      el({ color: [i * 19, 0, 0], spacing: [{ kind: 'gap', px: 13 }] }),
    )
    expect(tokenRule(many, SCALES, false).map((f) => f.rule)).toContain('scale/colors')
    const declared = {
      ...NONE,
      space: [{ name: '--gap', px: 13 }],
      color: many.map((m, i) => ({ name: `--c${i}`, rgb: hexToRgb(hexOf(m.color)) })),
    }
    expect(tokenRule(many, SCALES, false, declared)).toEqual([])
  })

  it('evaluate: takes the declared tokens from the page measurement', () => {
    const desktop: InPageResult = {
      title: '',
      viewport: { width: 1280, height: 800 },
      page: { width: 1280, height: 800 },
      overflow: null,
      targets: [],
      elements: [offScale],
      truncated: false,
      headings: [{ level: 1, text: 'Title', selector: 'h1' }],
      landmarks: [],
      scales: { ...SCALES, color: [] },
      declared: {
        space: [{ name: '--pad', px: 13 }],
        text: [{ name: '--pad', px: 19 }],
        radius: [{ name: '--pad', px: 5 }],
        color: [{ name: '--brand', rgb: [15, 118, 110] }],
      },
    }
    const r = evaluate({ desktop, overflow: [], targets: [], axe: null })
    expect(r.findings.filter((f) => f.category === 'tokens')).toEqual([])
  })
})

const hexOf = (c: readonly number[] | null): string =>
  `#${(c ?? [0, 0, 0]).map((n) => n.toString(16).padStart(2, '0')).join('')}`

describe('target', () => {
  it('passes URLs through and rejects what is neither a URL nor an html file', () => {
    expect(resolveTarget('https://example.test/a')).toBe('https://example.test/a')
    expect(resolveTarget('file:///tmp/a.html')).toBe('file:///tmp/a.html')
    expect(() => resolveTarget('page')).toThrow(/not a URL or an \.html file/)
    expect(() => resolveTarget('missing.html', '/nonexistent')).toThrow(/no such file/)
  })

  it('the missing-Playwright message is one line with the install command', () => {
    expect(PLAYWRIGHT_MISSING).not.toContain('\n')
    expect(PLAYWRIGHT_MISSING).toContain('pnpm add -D playwright')
  })

  it('score: a token rule loses points by share of off-scale values, not by hit count', () => {
    const many = (off: number, total: number) =>
      tokenRule(
        Array.from({ length: total }, (_, i) =>
          el({ spacing: [{ kind: 'padding', px: i < off ? 13 : 16 }] }),
        ),
        SCALES,
        true,
      )
    const tokens = (off: number, total: number): number =>
      score(group(many(off, total))).categories.tokens
    // 3 hits used to zero the rule; 3 of 100 is a stray value, not a habit
    expect(tokens(3, 100)).toBe(98)
    expect(tokens(50, 100)).toBe(70)
    expect(tokens(100, 100)).toBe(40)
    // more hits at the same share: same score
    expect(tokens(5, 10)).toBe(tokens(50, 100))
  })

  it('tokens: every distinct off-scale value is listed once per rule, with counts', () => {
    const out = group(
      tokenRule(
        [
          el({ selector: 'a', spacing: [{ kind: 'padding', px: 13 }] }),
          el({ selector: 'b', spacing: [{ kind: 'padding', px: 13 }] }),
          el({ selector: 'c', spacing: [{ kind: 'gap', px: 10 }] }),
          el({ selector: 'd', spacing: [{ kind: 'margin', px: 5 }] }),
        ],
        SCALES,
        true,
      ),
    )
    expect(out).toHaveLength(1)
    expect(out[0]!.values!.map((v) => [v.value, v.count])).toEqual([
      ['padding 13px', 2],
      ['gap 10px', 1],
      ['margin 5px', 1],
    ])
    expect(out[0]!.count).toBe(4)
    expect(out[0]!.share).toBe(1)
  })

  it('format: lists off-scale values, capped in text, whole in the finding', () => {
    const px = Array.from({ length: 12 }, (_, i) => 30 + i * 3 + 0.1)
    const [f] = group(
      tokenRule(
        px.map((p) => el({ spacing: [{ kind: 'padding', px: p }] })),
        SCALES,
        true,
      ),
    )
    expect(f!.values).toHaveLength(12)
    const line = formatFinding(f!)
    expect(line).toContain('padding 30.1px → ')
    expect(line).toContain('+4 more (--json)')
    expect(line).not.toContain('padding 63.1px')
  })

  it('tokens: a fluid font-size is not held to the type scale or counted as measured', () => {
    const fluid = el({ text: 5, fontSize: 38.4, fluidFont: true })
    expect(tokenRule([fluid], SCALES, true)).toEqual([])
    const rigid = el({ text: 5, fontSize: 38.4 })
    expect(tokenRule([fluid, rigid], SCALES, true)[0]).toMatchObject({
      rule: 'token/font-size',
      share: 1,
    })
  })
})
