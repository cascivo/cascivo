/**
 * Resolves which custom properties an element actually ends up with when the
 * canonical base theme and a `cascivo theme create` overlay are both loaded.
 * A tiny cascade model rather than a DOM: it matches the selector shapes the
 * theme files use (`[data-theme='x']`, `:root:not([data-theme])`, `html`) and
 * treats anything else (descendants, classes, pseudo-elements) as no match.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from './config'
import { configToCSS } from './css'

interface El {
  tag: string
  root: boolean
  attrs: Record<string, string>
}

function closingParen(s: string, open: number): number {
  let depth = 0
  for (let i = open; i < s.length; i++) {
    if (s[i] === '(') depth++
    else if (s[i] === ')' && --depth === 0) return i
  }
  return -1
}

function matchesCompound(selector: string, el: El): boolean {
  let rest = selector.trim()
  if (!rest) return false
  while (rest) {
    let ok: boolean
    let used: number
    const attr = /^\[([\w-]+)(?:=['"]([^'"]*)['"])?\]/.exec(rest)
    const tag = /^[a-z][a-z0-9]*/.exec(rest)
    if (rest.startsWith(':root')) {
      ok = el.root
      used = ':root'.length
    } else if (rest.startsWith(':not(')) {
      const end = closingParen(rest, ':not'.length)
      if (end === -1) return false
      ok = !matchesCompound(rest.slice(':not('.length, end), el)
      used = end + 1
    } else if (attr) {
      const [whole, name = '', value] = attr
      ok = name in el.attrs && (value === undefined || el.attrs[name] === value)
      used = whole.length
    } else if (tag) {
      ok = el.tag === tag[0]
      used = tag[0].length
    } else {
      return false
    }
    if (!ok) return false
    rest = rest.slice(used)
  }
  return true
}

function splitSelectorList(list: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < list.length; i++) {
    if (list[i] === '(') depth++
    else if (list[i] === ')') depth--
    else if (list[i] === ',' && depth === 0) {
      out.push(list.slice(start, i))
      start = i + 1
    }
  }
  out.push(list.slice(start))
  return out
}

/** Declarations of every innermost rule whose selector matches `el`, in source order. */
function declarationsFor(css: string, el: El): Map<string, string> {
  const decls = new Map<string, string>()
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const rule of clean.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const [, selectors = '', body = ''] = rule
    if (!splitSelectorList(selectors).some((s) => matchesCompound(s, el))) continue
    for (const d of body.matchAll(/([\w-]+)\s*:\s*([^;]+);/g)) {
      if (d[1] && d[2]) decls.set(d[1], d[2].trim())
    }
  }
  return decls
}

/** Custom properties inherit; the element's own rules win over its ancestors'. */
function resolved(css: string, chain: El[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const el of chain) for (const [k, v] of declarationsFor(css, el)) out.set(k, v)
  return out
}

const baseThemeCss = (mode: 'light' | 'dark') =>
  readFileSync(fileURLToPath(new URL(`../../themes/src/${mode}.css`, import.meta.url)), 'utf8')

const SURFACE_AND_TEXT = [
  '--cascivo-color-background',
  '--cascivo-color-surface',
  '--cascivo-color-foreground',
  '--cascivo-color-text',
] as const

describe.each(['light', 'dark'] as const)('theme create overlay on a %s base', (baseMode) => {
  const overlay = configToCSS(
    { ...DEFAULT_CONFIG, baseMode },
    { themeName: 'acme', includeBase: true },
  )
  // What the CLI tells adopters to load: the base theme, then the overlay.
  const page = `${baseThemeCss(baseMode)}\n${overlay}`

  const placements: [string, El[]][] = [
    ['<html data-theme="acme">', [{ tag: 'html', root: true, attrs: { 'data-theme': 'acme' } }]],
    [
      '<div data-theme="acme"> in an unthemed page',
      [
        { tag: 'html', root: true, attrs: {} },
        { tag: 'div', root: false, attrs: { 'data-theme': 'acme' } },
      ],
    ],
  ]

  it.each(placements)('styles surface and text on %s', (_label, chain) => {
    const tokens = resolved(page, chain)
    for (const token of SURFACE_AND_TEXT) {
      expect(tokens.get(token), `${token} unset`).toBeDefined()
    }
    expect(tokens.get('color-scheme')).toBe(baseMode)
    expect(tokens.get('--cascivo-color-accent')).toMatch(/^oklch\(/)
  })
})

describe('the accent-only overlay (no includeBase)', () => {
  // Documents the bug includeBase fixes: on a dark base nothing styles the
  // themed element's surface, because dark.css only matches [data-theme='dark'].
  it('leaves surface unset on a dark base', () => {
    const overlay = configToCSS({ ...DEFAULT_CONFIG, baseMode: 'dark' }, { themeName: 'acme' })
    const tokens = resolved(`${baseThemeCss('dark')}\n${overlay}`, [
      { tag: 'html', root: true, attrs: { 'data-theme': 'acme' } },
    ])
    expect(tokens.get('--cascivo-color-surface')).toBeUndefined()
  })
})
