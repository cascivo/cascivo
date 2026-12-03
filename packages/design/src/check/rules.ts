/**
 * Every rule `check` applies, as pure functions over what the browser measured.
 *
 * A rule returns one {@link RawFinding} per offending element. Its `fix` is deliberately
 * free of per-element detail where it can be, because findings that share a rule and a fix
 * are reported once with a count.
 */
import {
  AA_LARGE_TEXT,
  AA_TEXT,
  contrastRatio,
  ensureContrast,
  rgbToHex,
  srgb8ToLinear,
  srgbToOklch,
  oklchToDisplayRgb,
  type RGB,
} from '../shared/color.ts'
import type {
  ElementSample,
  HeadingSample,
  InPageResult,
  Rgb8,
  TargetSample,
} from '../shared/inpage.ts'
import { MIN_TARGET_AA_PX, MIN_TARGET_PX, type OverflowMeasure } from '../shared/mobile.ts'
import {
  COLOR_TOLERANCE,
  nearestColor,
  nearestLength,
  onFourPxGrid,
  onLengthScale,
  type ColorToken,
  type Scales,
} from '../shared/tokens.ts'
import { CATEGORIES } from './score.ts'
import spec from './spec.json' with { type: 'json' }
import type { Finding, FindingValue, RawFinding } from './types.ts'

/** Thresholds the hierarchy and scale rules hold a page to. */
export const LIMITS: {
  /** Minimum size for running text, CSS px. */
  readonly bodyTextPx: number
  /** Text shorter than this is a label or caption, not running text. */
  readonly bodyTextChars: number
  /** Longest comfortable line, in `ch`. */
  readonly lineCh: number
  /** Most distinct font sizes a page should need. */
  readonly fontSizes: number
  /** Most distinct colours a page without tokens should need. */
  readonly colors: number
  /** Spacing at or below this is a hairline, not a rhythm step. */
  readonly hairlinePx: number
} = spec.limits

const linear = (c: Rgb8): RGB => srgb8ToLinear(c[0], c[1], c[2])
const hex = (c: Rgb8): string => rgbToHex(linear(c))
const fmt = (n: number): string => String(Math.round(n * 100) / 100)

// ── mobile ──────────────────────────────────────────────────────────────────

export function overflowRule(measures: readonly OverflowMeasure[]): RawFinding[] {
  const failing = measures.filter((m) => m.scrollWidth > m.innerWidth)
  if (failing.length === 0) return []
  const widths = failing.map((m) => m.width).join('/')
  const worst = failing.reduce((a, b) =>
    b.scrollWidth - b.innerWidth > a.scrollWidth - a.innerWidth ? b : a,
  )
  const by = worst.scrollWidth - worst.innerWidth
  const offenders = [...new Set(failing.flatMap((m) => m.offenders))]
  const base = {
    rule: 'overflow',
    category: 'mobile',
    level: 'error',
    message: `scrolls sideways at ${widths}px (${by}px too wide at ${worst.width}px)`,
    fix: 'let it shrink or wrap: min-inline-size: 0, max-inline-size: 100%, flex-wrap: wrap',
  } as const
  return offenders.length === 0 ? [base] : offenders.map((selector) => ({ ...base, selector }))
}

export function targetRule(targets: readonly TargetSample[]): RawFinding[] {
  const out: RawFinding[] = []
  for (const t of targets) {
    if (t.inline) continue
    const side = Math.min(t.width, t.height)
    if (side >= MIN_TARGET_PX - 0.5) continue
    out.push({
      rule: 'touch-target',
      category: 'mobile',
      level: side < MIN_TARGET_AA_PX ? 'error' : 'warn',
      message: `${fmt(t.width)}×${fmt(t.height)}px touch target, needs ${MIN_TARGET_PX}×${MIN_TARGET_PX}`,
      fix: 'min-block-size + min-inline-size: var(--cascivo-target-min-coarse, 2.75rem) in @media (pointer: coarse)',
      selector: t.selector,
    })
  }
  return out
}

// ── axe ─────────────────────────────────────────────────────────────────────

/** An axe-core violation, reduced to the fields a finding needs. */
export interface AxeViolation {
  id: string
  impact: string
  help: string
  nodes: { target: string; summary: string }[]
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Narrow whatever `axe.run` returned in the page (a payload the page could have shaped). */
export function parseAxe(payload: unknown): AxeViolation[] {
  if (!isRecord(payload) || !Array.isArray(payload['violations'])) return []
  const out: AxeViolation[] = []
  for (const v of payload['violations']) {
    if (!isRecord(v) || typeof v['id'] !== 'string' || !Array.isArray(v['nodes'])) continue
    const nodes: AxeViolation['nodes'] = []
    for (const n of v['nodes']) {
      if (!isRecord(n)) continue
      const target = Array.isArray(n['target']) ? n['target'].map(String).join(' ') : ''
      const summary = typeof n['failureSummary'] === 'string' ? n['failureSummary'] : ''
      nodes.push({ target, summary })
    }
    out.push({
      id: v['id'],
      impact: typeof v['impact'] === 'string' ? v['impact'] : 'serious',
      help: typeof v['help'] === 'string' ? v['help'] : v['id'],
      nodes,
    })
  }
  return out
}

/** The first concrete instruction in axe's "Fix any of the following:" summary. */
function axeFix(summary: string, fallback: string): string {
  const lines = summary
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !/^Fix (any|all) of the following:?$/i.test(l))
  return lines[0] ?? fallback
}

export function axeRule(violations: readonly AxeViolation[]): RawFinding[] {
  const out: RawFinding[] = []
  for (const v of violations) {
    const level = v.impact === 'critical' || v.impact === 'serious' ? 'error' : 'warn'
    const nodes = v.nodes.length > 0 ? v.nodes : [{ target: '', summary: '' }]
    for (const node of nodes) {
      out.push({
        rule: `axe/${v.id}`,
        category: 'a11y',
        level,
        message: v.help,
        fix: axeFix(node.summary, v.help),
        ...(node.target ? { selector: node.target } : {}),
      })
    }
  }
  return out
}

// ── contrast ────────────────────────────────────────────────────────────────

/** WCAG's "large text": 24px, or 18.66px (14pt) bold. */
const isLargeText = (el: ElementSample): boolean =>
  el.fontSize >= 24 || (el.bold && el.fontSize >= 18.66)

/** Semantic text roles first, so a suggestion names `--cascivo-color-text`, not a ramp step. */
const semanticFirst = (palette: readonly ColorToken[]): ColorToken[] =>
  [...palette].sort(
    (a, b) =>
      Number(b.name.startsWith('--cascivo-color-')) - Number(a.name.startsWith('--cascivo-color-')),
  )

export function contrastRule(
  elements: readonly ElementSample[],
  palette: readonly ColorToken[],
): RawFinding[] {
  const out: RawFinding[] = []
  const ordered = semanticFirst(palette)
  for (const el of elements) {
    if (el.text === 0 || !el.color || !el.bg) continue
    const fg = linear(el.color)
    const bg = linear(el.bg)
    const min = isLargeText(el) ? AA_LARGE_TEXT : AA_TEXT
    const ratio = contrastRatio(fg, bg)
    if (ratio >= min) continue
    // Prefer a token that reads on this background and is closest to what was intended.
    const readable = ordered.filter((t) => contrastRatio(t.rgb, bg) >= min)
    const token = nearestColor(fg, readable)?.token
    const fix = token
      ? `color: var(${token.name})`
      : `color: ${rgbToHex(oklchToDisplayRgb(ensureContrast(srgbToOklch(fg), bg, min)))} or stronger`
    out.push({
      rule: 'contrast',
      category: 'contrast',
      level: 'error',
      message: `${ratio.toFixed(2)}:1, needs ${min}:1 (${hex(el.color)} on ${hex(el.bg)})`,
      fix,
      selector: el.selector,
    })
  }
  return out
}

// ── tokens ──────────────────────────────────────────────────────────────────

/** Resolved scales count as "this page uses cascivo" once the spacing ramp is present. */
export const usesCascivo = (scales: InPageResult['scales']): boolean => scales.space.length >= 3

/** The page's own resolved scales, as the shape the matchers take. */
export function pageScales(scales: InPageResult['scales'] | InPageResult['declared']): Scales {
  return {
    space: scales.space,
    text: scales.text,
    radius: scales.radius,
    color: scales.color.map((c) => ({ name: c.name, rgb: linear(c.rgb) })),
  }
}

const NO_SCALES: Scales = { space: [], text: [], radius: [], color: [] }

/**
 * Token adherence. On a cascivo page every computed value is matched against the page's
 * own resolved tokens (so a theme's retuned radius is the scale); on any other page the
 * same values are held to a 4px grid and a colour budget.
 *
 * `declared` is what the project added for itself (DESIGN.md front matter, custom properties
 * on `:root`): a value that matches one is on-scale on either kind of page, and a declared
 * colour does not use up the colour budget. Fixes still name cascivo tokens only.
 */
export function tokenRule(
  elements: readonly ElementSample[],
  scales: Scales,
  cascivo: boolean,
  declared: Scales = NO_SCALES,
): RawFinding[] {
  const out: RawFinding[] = []
  // Per rule: how many values were measured, so the score is a share, not a count.
  const measured = new Map<string, number>()
  const seen = (rule: string): void => void measured.set(rule, (measured.get(rule) ?? 0) + 1)
  const palette = semanticFirst(scales.color)
  const colors = new Set<string>()
  const ownColor = (c: Rgb8): boolean => {
    const near = nearestColor(linear(c), declared.color)
    return near !== undefined && near.distance <= COLOR_TOLERANCE
  }

  for (const el of elements) {
    for (const s of el.spacing) {
      if (s.px <= LIMITS.hairlinePx) continue
      seen(cascivo ? 'token/spacing' : 'scale/spacing')
      if (onLengthScale(s.px, declared.space)) continue
      if (cascivo) {
        if (onLengthScale(s.px, scales.space)) continue
        const near = nearestLength(s.px, scales.space)
        out.push({
          rule: 'token/spacing',
          category: 'tokens',
          level: 'warn',
          message: `${s.kind} ${fmt(s.px)}px is off the spacing scale`,
          value: `${s.kind} ${fmt(s.px)}px`,
          fix: near ? `var(${near.name}) (${fmt(near.px)}px)` : 'use a --cascivo-space-* step',
          selector: el.selector,
        })
      } else if (!onFourPxGrid(s.px)) {
        const down = Math.floor(s.px / 4) * 4
        out.push({
          rule: 'scale/spacing',
          category: 'tokens',
          level: 'warn',
          message: `${s.kind} ${fmt(s.px)}px is off the 4px grid`,
          value: `${s.kind} ${fmt(s.px)}px`,
          fix: `use ${down}px or ${down + 4}px`,
          selector: el.selector,
        })
      }
    }

    // A fluid size is one token by design; it resolves to a different px at every width.
    if (cascivo && el.text > 0 && scales.text.length > 0 && !el.fluidFont) seen('token/font-size')
    if (
      cascivo &&
      el.text > 0 &&
      scales.text.length > 0 &&
      !el.fluidFont &&
      !onLengthScale(el.fontSize, scales.text) &&
      !onLengthScale(el.fontSize, declared.text)
    ) {
      const near = nearestLength(el.fontSize, scales.text)
      out.push({
        rule: 'token/font-size',
        category: 'tokens',
        level: 'warn',
        message: `font-size ${fmt(el.fontSize)}px is off the type scale`,
        value: `font-size ${fmt(el.fontSize)}px`,
        fix: near ? `var(${near.name}) (${fmt(near.px)}px)` : 'use a --cascivo-text-* step',
        selector: el.selector,
      })
    }

    if (cascivo && el.radius > 0 && scales.radius.length > 0) seen('token/radius')
    if (
      cascivo &&
      el.radius > 0 &&
      scales.radius.length > 0 &&
      !onLengthScale(el.radius, scales.radius) &&
      !onLengthScale(el.radius, declared.radius)
    ) {
      const near = nearestLength(el.radius, scales.radius)
      out.push({
        rule: 'token/radius',
        category: 'tokens',
        level: 'warn',
        message: `border-radius ${fmt(el.radius)}px is off the radius scale`,
        value: `border-radius ${fmt(el.radius)}px`,
        fix: near ? `var(${near.name}) (${fmt(near.px)}px)` : 'use a --cascivo-radius-* token',
        selector: el.selector,
      })
    }

    const painted: Rgb8[] = []
    if (el.color && el.solidColor) painted.push(el.color)
    if (el.ownBg) painted.push(el.ownBg)
    for (const c of painted) {
      if (cascivo && palette.length > 0) seen('token/color')
      if (ownColor(c)) continue
      colors.add(hex(c))
      if (!cascivo || palette.length === 0) continue
      const near = nearestColor(linear(c), palette)
      if (!near || near.distance <= COLOR_TOLERANCE) continue
      out.push({
        rule: 'token/color',
        category: 'tokens',
        level: 'warn',
        message: `${hex(c)} is not a theme colour`,
        value: hex(c),
        fix: `var(${near.token.name})`,
        selector: el.selector,
      })
    }
  }

  if (!cascivo && colors.size > LIMITS.colors) {
    out.push({
      rule: 'scale/colors',
      category: 'tokens',
      level: 'warn',
      message: `${colors.size} distinct colours`,
      fix: `keep to ${LIMITS.colors}: one neutral ramp, one accent, status colours`,
      share: (colors.size - LIMITS.colors) / colors.size,
    })
  }
  const off = new Map<string, number>()
  for (const f of out) if (f.value !== undefined) off.set(f.rule, (off.get(f.rule) ?? 0) + 1)
  return out.map((f) => {
    const total = measured.get(f.rule)
    return f.value !== undefined && total ? { ...f, share: (off.get(f.rule) ?? 0) / total } : f
  })
}

// ── hierarchy ───────────────────────────────────────────────────────────────

const BLOCK_TEXT = new Set(['p', 'li', 'dd', 'blockquote'])

export function hierarchyRule(
  headings: readonly HeadingSample[],
  elements: readonly ElementSample[],
): RawFinding[] {
  const out: RawFinding[] = []
  const h1 = headings.filter((h) => h.level === 1)
  if (h1.length === 0) {
    out.push({
      rule: 'hierarchy/h1',
      category: 'hierarchy',
      level: 'error',
      message: 'no <h1>',
      fix: 'give the page exactly one <h1> naming it',
    })
  }
  for (const extra of h1.slice(1)) {
    out.push({
      rule: 'hierarchy/h1',
      category: 'hierarchy',
      level: 'warn',
      message: `${h1.length} <h1> elements`,
      fix: 'keep one <h1>; demote the others to <h2>',
      selector: extra.selector,
    })
  }

  let previous = 0
  for (const h of headings) {
    if (previous > 0 && h.level > previous + 1) {
      out.push({
        rule: 'hierarchy/heading-order',
        category: 'hierarchy',
        level: 'warn',
        message: `h${h.level} follows h${previous}`,
        fix: `use <h${previous + 1}>: heading levels go down one step at a time`,
        selector: h.selector,
      })
    }
    previous = h.level
  }

  const sizes = new Set<number>()
  for (const el of elements) {
    if (el.text === 0) continue
    sizes.add(Math.round(el.fontSize * 2) / 2)
    if (!BLOCK_TEXT.has(el.tag)) continue
    if (
      !el.uppercase &&
      el.text >= LIMITS.bodyTextChars &&
      el.fontSize < LIMITS.bodyTextPx - 0.01
    ) {
      out.push({
        rule: 'hierarchy/body-text',
        category: 'hierarchy',
        level: 'warn',
        message: `${fmt(el.fontSize)}px running text, needs ${LIMITS.bodyTextPx}px`,
        fix: 'font-size: var(--cascivo-text-base, 1rem)',
        selector: el.selector,
      })
    }
    if (el.lines >= 2 && el.lineCh > LIMITS.lineCh) {
      out.push({
        rule: 'hierarchy/line-length',
        category: 'hierarchy',
        level: 'warn',
        message: `lines run ${el.lineCh}ch, comfortable is ${LIMITS.lineCh}ch`,
        fix: 'max-inline-size: 65ch',
        selector: el.selector,
      })
    }
  }
  if (sizes.size > LIMITS.fontSizes) {
    const list = [...sizes].sort((a, b) => a - b).join(', ')
    out.push({
      rule: 'hierarchy/font-sizes',
      category: 'hierarchy',
      level: 'warn',
      message: `${sizes.size} font sizes (${list}px)`,
      fix: `keep to ${LIMITS.fontSizes}: use the --cascivo-text-* scale`,
    })
  }
  return out
}

// ── merge ───────────────────────────────────────────────────────────────────

/**
 * Merge findings that share a rule and a fix, then order them: errors first, then by
 * category, then the most widespread. Stable for equal keys, so output is deterministic.
 */
export function group(raw: readonly RawFinding[]): Finding[] {
  const groups = new Map<string, Finding>()
  for (const f of raw) {
    // A token rule is one finding listing every off-scale value, so one run shows them all.
    const key = f.value !== undefined ? f.rule : `${f.rule}\n${f.fix}`
    const hit = groups.get(key)
    if (f.value !== undefined) {
      const first = !hit
      const g = hit ?? {
        rule: f.rule,
        category: f.category,
        level: f.level,
        message: '',
        fix: '',
        count: 0,
        selectors: [] as string[],
        values: [] as FindingValue[],
        ...(f.share !== undefined ? { share: f.share } : {}),
      }
      g.count += 1
      if (f.selector !== undefined && !g.selectors.includes(f.selector))
        g.selectors.push(f.selector)
      const values = g.values ?? []
      const v = values.find((x) => x.value === f.value && x.fix === f.fix)
      if (v) v.count += 1
      else values.push({ value: f.value, fix: f.fix, count: 1 })
      g.values = values
      if (first) groups.set(key, g)
    } else if (hit) {
      hit.count += 1
      if (f.level === 'error') hit.level = 'error'
      if (f.selector !== undefined && !hit.selectors.includes(f.selector)) {
        hit.selectors.push(f.selector)
      }
    } else {
      groups.set(key, {
        rule: f.rule,
        category: f.category,
        level: f.level,
        message: f.message,
        fix: f.fix,
        ...(f.selector !== undefined ? { selector: f.selector } : {}),
        count: 1,
        selectors: f.selector !== undefined ? [f.selector] : [],
      })
    }
  }
  for (const g of groups.values()) {
    if (!g.values) continue
    g.values.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    const pct = Math.round((g.share ?? 0) * 100)
    g.message = `${g.values.length} off-scale value${g.values.length === 1 ? '' : 's'} on ${g.count} element${g.count === 1 ? '' : 's'}, ${pct}% of those measured`
    g.fix = g.values.length === 1 ? g.values[0]!.fix : 'snap each value to its nearest step'
    if (g.selectors[0] !== undefined) g.selector = g.selectors[0]
  }
  return [...groups.values()].sort(
    (a, b) =>
      Number(b.level === 'error') - Number(a.level === 'error') ||
      CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
      b.count - a.count ||
      a.rule.localeCompare(b.rule),
  )
}
