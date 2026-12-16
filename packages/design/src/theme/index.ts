import { accentScale } from '@cascivo/theme-kit'
import {
  AA_TEXT,
  contrastRatio,
  ensureContrast,
  fitGamut,
  formatOklch,
  hexToRgb,
  oklchToDisplayRgb,
  rgbToHex,
  srgbToOklch,
  type Oklch,
} from '../shared/color.ts'
import { FILLS, SURFACES, TEXT_ON_SURFACES, TINTS } from './pairs.ts'

/** Options for {@link theme}. */
export interface ThemeOptions {
  /** The brand colour as hex, e.g. `#0079bf`. */
  seed: string
  /** Light or dark surfaces (default `light`). */
  mode?: 'light' | 'dark'
  /** The `data-theme` value the tokens attach to (default `custom`). */
  name?: string
}

/** A theme derived from one seed colour. */
export interface ThemeResult {
  /** The seed colour, normalized to `#rrggbb`. */
  seed: string
  /** The mode the theme was generated for. */
  mode: 'light' | 'dark'
  /** The `data-theme` value the stylesheet targets. */
  name: string
  /** The theme as a CSS stylesheet, in `@layer cascivo.theme`. */
  css: string
}

/** A token's value: a colour that can still be tuned, or CSS text that is final. */
type Value = Oklch | string

const isColor = (v: Value | undefined): v is Oklch => typeof v === 'object'

/** Chroma above this is louder than any shipped theme's accent. */
const MAX_CHROMA = 0.25

/**
 * Every semantic token a theme must define, in the order `@cascivo/themes` writes them.
 * The key set is held equal to `light.css` by this package's tests, which is the same
 * contract `packages/themes/src/parity.test.ts` holds the shipped themes to.
 */
function tokens(mode: 'light' | 'dark', hue: number, chroma: number): Record<string, Value> {
  const light = mode === 'light'
  /** A neutral, tinted toward the seed so greys sit with the accent instead of beside it. */
  const n = (l: number, c: number): Oklch => ({ l, c, h: hue })
  const lch = (l: number, c: number, h: number): Oklch => ({ l, c, h })
  const pick = <T>(a: T, b: T): T => (light ? a : b)
  const accent = accentScale({ baseMode: mode, accentHue: hue, accentChroma: chroma })
  const white = lch(1, 0, 0)
  const ink = n(0.145, 0.005)

  return {
    '--cascivo-disabled-opacity': '0.5',
    '--cascivo-hover-opacity': '0.8',
    '--cascivo-font-display': 'var(--cascivo-font-sans)',

    '--cascivo-color-background': pick(white, n(0.145, 0.005)),
    '--cascivo-color-surface': pick(n(0.985, 0.002), n(0.185, 0.007)),
    '--cascivo-color-surface-2': pick(n(0.967, 0.003), n(0.22, 0.008)),
    '--cascivo-color-bg': 'var(--cascivo-color-background)',
    '--cascivo-color-bg-subtle': 'var(--cascivo-color-surface)',
    '--cascivo-color-surface-raised': pick(
      'var(--cascivo-color-surface)',
      'var(--cascivo-color-surface-2)',
    ),
    '--cascivo-color-surface-overlay': pick(
      'var(--cascivo-color-background)',
      'var(--cascivo-color-surface)',
    ),
    '--cascivo-color-border': pick(n(0.928, 0.006), n(0.27, 0.008)),
    '--cascivo-color-border-strong': pick(n(0.872, 0.008), n(0.32, 0.01)),
    '--cascivo-border-subtle': pick(n(0.928, 0.006), n(0.24, 0.008)),
    '--cascivo-border-default': pick(n(0.872, 0.008), n(0.27, 0.008)),
    '--cascivo-border-strong': pick(n(0.707, 0.015), n(0.36, 0.012)),

    '--cascivo-color-foreground': pick(ink, n(0.985, 0.002)),
    '--cascivo-color-foreground-muted': pick(n(0.5, 0.018), n(0.707, 0.015)),
    '--cascivo-color-text': 'var(--cascivo-color-foreground)',
    '--cascivo-color-text-subtle': pick(n(0.446, 0.018), n(0.707, 0.015)),
    '--cascivo-color-text-muted': pick(n(0.5, 0.016), n(0.65, 0.016)),
    '--cascivo-color-text-on-accent': pick(white, ink),
    '--cascivo-color-text-on-destructive': white,

    '--cascivo-color-accent': accent.accent,
    '--cascivo-color-accent-foreground': 'var(--cascivo-color-text-on-accent)',
    '--cascivo-color-accent-hover': accent.hover,
    '--cascivo-color-accent-active': accent.active,
    '--cascivo-color-accent-subtle': pick(accent.subtle, n(0.25, Math.min(chroma, 0.04))),
    '--cascivo-color-accent-muted': pick(accent.muted, n(0.32, Math.min(chroma, 0.06))),
    // The accent used as type: derived below so it reads on every surface, whatever the fill.
    '--cascivo-color-accent-text': accent.accent,
    '--cascivo-color-accent-text-hover': accent.hover,
    // The "new / act" spark: a seed theme has one highlight, so it follows the accent.
    '--cascivo-color-spark': 'var(--cascivo-color-accent)',
    '--cascivo-color-spark-fg': 'var(--cascivo-color-text-on-accent)',
    '--cascivo-color-spark-edge': 'transparent',

    '--cascivo-color-primary': pick(lch(0.205, 0, 0), lch(0.922, 0, 0)),
    '--cascivo-color-primary-fg': pick(lch(0.985, 0, 0), lch(0.205, 0, 0)),
    '--cascivo-color-primary-hover': pick(lch(0.27, 0, 0), lch(0.86, 0, 0)),
    '--cascivo-color-primary-active': pick(lch(0.32, 0, 0), lch(0.8, 0, 0)),
    '--cascivo-color-active-bg': pick('oklch(0.145 0.005 264 / 6%)', 'oklch(1 0 0 / 8%)'),

    '--cascivo-color-destructive': pick(lch(0.54, 0.188, 22), lch(0.72, 0.16, 22)),
    '--cascivo-color-destructive-hover': pick(lch(0.448, 0.17, 22), lch(0.628, 0.188, 22)),
    '--cascivo-color-destructive-subtle': pick(lch(0.971, 0.013, 22), lch(0.25, 0.05, 22)),

    '--cascivo-color-error': pick(lch(0.628, 0.188, 22), lch(0.72, 0.16, 22)),
    '--cascivo-color-warning': pick(lch(0.768, 0.145, 75), lch(0.82, 0.13, 75)),
    '--cascivo-color-success': pick(lch(0.648, 0.15, 145), lch(0.72, 0.13, 145)),
    '--cascivo-color-success-subtle': pick(lch(0.982, 0.018, 145), lch(0.25, 0.04, 145)),
    '--cascivo-color-warning-subtle': pick(lch(0.98, 0.02, 75), lch(0.25, 0.04, 75)),
    '--cascivo-color-info': pick(lch(0.546, 0.224, 250), lch(0.65, 0.2, 250)),
    '--cascivo-color-info-subtle': pick(lch(0.97, 0.025, 250), lch(0.25, 0.05, 250)),
    '--cascivo-color-success-foreground': pick(lch(0.45, 0.14, 145), lch(0.72, 0.13, 145)),
    '--cascivo-color-warning-foreground': pick(lch(0.5, 0.14, 75), lch(0.82, 0.13, 75)),
    '--cascivo-color-destructive-foreground': pick(lch(0.448, 0.17, 22), lch(0.85, 0.12, 22)),
    '--cascivo-color-info-foreground': pick(lch(0.45, 0.19, 250), lch(0.75, 0.16, 250)),

    '--cascivo-radius-base': '0.375rem',
    '--cascivo-radius-control': 'var(--cascivo-radius-base)',
    '--cascivo-radius-field': 'var(--cascivo-radius-base)',
    '--cascivo-radius-item': 'calc(var(--cascivo-radius-base) * 0.66)',
    '--cascivo-radius-overlay': 'calc(var(--cascivo-radius-base) * 2)',
    '--cascivo-radius-surface': 'calc(var(--cascivo-radius-base) * 1.66)',
    '--cascivo-radius-indicator': 'calc(var(--cascivo-radius-base) / 2)',
    '--cascivo-radius-full': '9999px',
    '--cascivo-radius-component': 'var(--cascivo-radius-base)',
    '--cascivo-radius-button': 'var(--cascivo-radius-base)',
    '--cascivo-radius-input': 'var(--cascivo-radius-base)',
    '--cascivo-radius-card': 'calc(var(--cascivo-radius-base) * 1.66)',
    '--cascivo-radius-badge': 'var(--cascivo-radius-full)',
    '--cascivo-radius-modal': 'calc(var(--cascivo-radius-base) * 2)',

    '--cascivo-shadow-xs': pick('0 1px 2px oklch(0 0 0 / 0.05)', 'none'),
    '--cascivo-shadow-sm': pick(
      '0 1px 3px oklch(0 0 0 / 0.07), 0 1px 2px oklch(0 0 0 / 0.04)',
      '0 1px 3px oklch(0 0 0 / 0.4)',
    ),
    '--cascivo-shadow-md': pick(
      '0 2px 8px oklch(0 0 0 / 0.07), 0 1px 2px oklch(0 0 0 / 0.04)',
      '0 2px 8px oklch(0 0 0 / 0.45)',
    ),
    '--cascivo-shadow-overlay': pick(
      '0 4px 32px oklch(0 0 0 / 0.16), 0 0 0 1px oklch(0 0 0 / 0.04)',
      '0 4px 32px oklch(0 0 0 / 0.6), 0 0 0 1px oklch(1 0 0 / 0.06)',
    ),
    '--cascivo-shadow-lg': 'var(--cascivo-shadow-overlay)',

    '--cascivo-ring-width': '2px',
    '--cascivo-ring-offset': '0px',
    '--cascivo-ring-color': `color-mix(in oklch, var(--cascivo-color-accent) ${pick(55, 65)}%, transparent)`,
    '--cascivo-color-focus-ring': n(pick(0.623, 0.65), chroma),
    '--cascivo-focus-ring': '0 0 0 var(--cascivo-ring-width) var(--cascivo-ring-color)',

    '--cascivo-chart-1': pick(lch(0.62, 0.13, 70), lch(0.8, 0.13, 70)),
    '--cascivo-chart-2': pick(lch(0.62, 0.11, 240), lch(0.8, 0.11, 240)),
    '--cascivo-chart-3': pick(lch(0.6, 0.13, 135), lch(0.73, 0.13, 165)),
    '--cascivo-chart-4': pick(lch(0.6, 0.18, 55), lch(0.95, 0.15, 100)),
    '--cascivo-chart-5': pick(lch(0.5, 0.13, 270), lch(0.63, 0.12, 250)),
    '--cascivo-chart-6': pick(lch(0.58, 0.16, 30), lch(0.68, 0.15, 40)),
    '--cascivo-chart-7': pick(lch(0.62, 0.12, 350), lch(0.73, 0.11, 350)),
    '--cascivo-chart-8': pick(lch(0.5, 0.12, 200), lch(0.72, 0.08, 200)),
    '--cascivo-chart-grid': 'var(--cascivo-color-border)',
    '--cascivo-chart-axis': 'var(--cascivo-color-text-muted)',
    '--cascivo-chart-fill-opacity': pick('0.25', '0.4'),
    '--cascivo-chart-fill-opacity-overlap': pick('0.125', '0.2'),
    '--cascivo-chart-bar-radius': '2px',

    '--cascivo-color-primary-content': 'var(--cascivo-color-primary-fg)',
    '--cascivo-color-accent-content': 'var(--cascivo-color-text-on-accent)',
    '--cascivo-color-destructive-content': 'var(--cascivo-color-text-on-destructive)',
    '--cascivo-color-info-content': white,
    '--cascivo-color-success-content': white,
    '--cascivo-color-warning-content': ink,
    '--cascivo-color-error-content': white,

    '--cascivo-color-secondary': pick(n(0.92, 0.004), n(0.27, 0.008)),
    '--cascivo-color-secondary-content': pick(n(0.27, 0.01), n(0.9, 0.004)),
    '--cascivo-color-secondary-hover': pick(n(0.86, 0.006), n(0.32, 0.01)),
    '--cascivo-color-secondary-subtle': pick(n(0.967, 0.002), n(0.22, 0.005)),
  }
}

/**
 * Tune lightness until every pair in the pairs in `./pairs.ts` passes.
 *
 * Two kinds of pair, two strategies. Text on a surface: the surface is fixed (it is the
 * page), so the ink moves. A label on a fill: the label snaps to whichever of white or ink
 * contrasts more, and then the *fill* moves, because a brand colour that cannot carry a
 * label is the thing that has to give.
 */
function tune(t: Record<string, Value>, hue: number): void {
  const color = (name: string): Oklch => {
    const v = t[name]
    if (!isColor(v)) throw new Error(`@cascivo/design: ${name} is not a tunable colour`)
    return v
  }
  const rgb = (name: string) => oklchToDisplayRgb(color(name))
  const white: Oklch = { l: 1, c: 0, h: 0 }
  const ink: Oklch = { l: 0.145, c: 0.005, h: hue }

  for (const [content, base, ...rest] of FILLS) {
    const fill = rgb(base!)
    const label =
      contrastRatio(oklchToDisplayRgb(white), fill) >= contrastRatio(oklchToDisplayRgb(ink), fill)
        ? white
        : ink
    t[content] = label
    for (const name of [base!, ...rest]) {
      t[name] = ensureContrast(color(name), oklchToDisplayRgb(label))
    }
  }

  // The accent as type starts from the (now final) fill colours.
  t['--cascivo-color-accent-text'] = color('--cascivo-color-accent')
  t['--cascivo-color-accent-text-hover'] = color('--cascivo-color-accent-hover')

  // Each pass can only push an ink further from every surface (they are all on the same
  // side of it), so one pass over the pairs reaches a fixed point.
  for (const [fg, bg] of [
    ...TEXT_ON_SURFACES.flatMap((f) => SURFACES.map((s) => [f, s] as const)),
    ...TINTS,
  ]) {
    t[fg] = ensureContrast(color(fg), rgb(bg))
  }
  for (const name of Object.keys(t)) {
    const v = t[name]
    if (isColor(v)) t[name] = fitGamut(v)
  }
}

/**
 * Derive a full theme from one seed colour.
 *
 * Deterministic: the seed's hue and chroma drive the accent ramp and tint the neutrals,
 * then lightness is adjusted until every text/surface pair clears WCAG AA. The result
 * defines every semantic token the shipped themes define, in `@layer cascivo.theme`.
 *
 * @param input - A hex colour (`#0079bf`), or options with `seed`, `mode` and `name`.
 */
export function theme(input: string | ThemeOptions): ThemeResult {
  const options = typeof input === 'string' ? { seed: input } : input
  const mode = options.mode ?? 'light'
  const name = options.name ?? 'custom'
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new Error(`@cascivo/design: theme name must be kebab-case, got "${name}"`)
  }
  let seedRgb
  try {
    seedRgb = hexToRgb(options.seed)
  } catch {
    throw new Error(
      `@cascivo/design: seed must be a hex colour like #0079bf, got "${options.seed}"`,
    )
  }
  const seed = srgbToOklch(seedRgb)
  const hue = Math.round(seed.h * 10) / 10
  const chroma = Math.round(Math.min(seed.c, MAX_CHROMA) * 1000) / 1000

  const t = tokens(mode, hue, chroma)
  tune(t, hue)

  const hex = rgbToHex(seedRgb)
  const body = Object.entries(t)
    .map(([key, value]) => `    ${key}: ${isColor(value) ? formatOklch(value) : value};`)
    .join('\n')
  const css = [
    `/* cascivo theme "${name}" (${mode}) from seed ${hex}. Text pairs meet WCAG AA ${AA_TEXT}:1. */`,
    `/* Use: import after @cascivo/tokens, then set data-theme="${name}" on <html>. */`,
    `@layer cascivo.theme {`,
    `  [data-theme='${name}'] {`,
    `    color-scheme: ${mode};`,
    body,
    `  }`,
    `}`,
    ``,
  ].join('\n')
  return { seed: hex, mode, name, css }
}
