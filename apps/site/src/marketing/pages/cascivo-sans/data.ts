// `scripts/fonts/sync-site.ts` and `scripts/checks/font-site-sync.test.ts` load this module
// directly under node, so it must stay framework-free.
import { SYMBOL_RANGES } from '../fonts/ranges.generated.ts'

export interface FontFile {
  name: string
  /** Repo-relative path of the build output this site copy mirrors. */
  source: string
  kind: 'web' | 'desktop' | 'licence'
  label: string
}

const BUILD = 'fonts/cascivo-sans/fonts/'

/** OFL reference faces for the compare switch, self-hosted under /fonts/compare/ and loaded
 *  only once a visitor turns the switch on (font.css). Named here so the landing budget can
 *  sanction them by exact name. */
export const COMPARE_FONT_FILES = [
  'inter-latin-wght-normal.woff2',
  'geist-latin-wght-normal.woff2',
  'ibm-plex-sans-latin-wght-normal.woff2',
] as const

export const FONT_FILES: readonly FontFile[] = [
  {
    name: 'CascivoSans-Latin[opsz,wght].woff2',
    source: `${BUILD}CascivoSans-Latin[opsz,wght].woff2`,
    kind: 'web',
    label: 'Upright — variable WOFF2, Latin',
  },
  {
    name: 'CascivoSans-Symbols[opsz,wght].woff2',
    source: `${BUILD}CascivoSans-Symbols[opsz,wght].woff2`,
    kind: 'web',
    label: 'Upright — variable WOFF2, symbols',
  },
  {
    name: 'CascivoSans[opsz,wght].woff2',
    source: `${BUILD}CascivoSans[opsz,wght].woff2`,
    kind: 'web',
    label: 'Upright — variable WOFF2, all scripts',
  },
  {
    name: 'CascivoSans-Italic-Latin[opsz,wght].woff2',
    source: `${BUILD}CascivoSans-Italic-Latin[opsz,wght].woff2`,
    kind: 'web',
    label: 'Italic — variable WOFF2, Latin',
  },
  {
    name: 'CascivoSans-Italic-Symbols[opsz,wght].woff2',
    source: `${BUILD}CascivoSans-Italic-Symbols[opsz,wght].woff2`,
    kind: 'web',
    label: 'Italic — variable WOFF2, symbols',
  },
  {
    name: 'CascivoSans-Italic[opsz,wght].woff2',
    source: `${BUILD}CascivoSans-Italic[opsz,wght].woff2`,
    kind: 'web',
    label: 'Italic — variable WOFF2, all scripts',
  },
  {
    name: 'CascivoSans-Regular.ttf',
    source: `${BUILD}CascivoSans-Regular.ttf`,
    kind: 'desktop',
    label: 'Regular',
  },
  {
    name: 'CascivoSans-Italic.ttf',
    source: `${BUILD}CascivoSans-Italic.ttf`,
    kind: 'desktop',
    label: 'Italic',
  },
  {
    name: 'CascivoSans-Bold.ttf',
    source: `${BUILD}CascivoSans-Bold.ttf`,
    kind: 'desktop',
    label: 'Bold',
  },
  {
    name: 'CascivoSans-BoldItalic.ttf',
    source: `${BUILD}CascivoSans-BoldItalic.ttf`,
    kind: 'desktop',
    label: 'Bold Italic',
  },
  {
    name: 'OFL.txt',
    source: 'fonts/cascivo-sans/OFL.txt',
    kind: 'licence',
    label: 'SIL Open Font License 1.1',
  },
]

export const FONT_BASE = '/fonts/cascivo-sans/'

/**
 * `encodeURI`, not `encodeURIComponent`: it keeps the comma literal, which is how the browser
 * requests the same file from `@font-face` — one spelling of each URL, not two.
 */
export function downloadHref(name: string): string {
  return encodeURI(FONT_BASE + name)
}

/**
 * How a page splits its text between a family's three web files. Most text needs the Latin slice alone.
 * Letters beyond Latin-1 ("Łódź", Ελληνικά) come from the full file and the other signs (∞ ‰ ⅔ ★) from the
 * small Symbols file; the browser downloads each only when a page has such a character. Where two ranges
 * overlap (œ, €, ★), the last rule wins, so the full file's comes first and the Symbols file's, whose range
 * is exact, last.
 */
export const LATIN_RANGE =
  'U+0-FF, U+131, U+152-153, U+2C6, U+2DA, U+2DC, U+2000-209F, U+20AC, U+2100-2BFF, U+E0B0-E0B3'
export const LETTERS_RANGE = 'U+100-1FFF, U+20A0-20BF, U+FB01-FB02'

const webOrder = (name: string): number =>
  name.includes('-Symbols') ? 2 : name.includes('-Latin') ? 1 : 0

/** The `unicode-range` of a web file. */
export function webRange(name: string): string {
  return SYMBOL_RANGES[name] ?? (webOrder(name) === 1 ? LATIN_RANGE : LETTERS_RANGE)
}

/** The `@font-face` rules for a family's web files, in the order they must be written. */
export function fontFaceRules(family: string, files: readonly FontFile[]): string {
  return files
    .filter((f) => f.kind === 'web')
    .sort((a, b) => webOrder(a.name) - webOrder(b.name))
    .map(
      (f) => `@font-face {
  font-family: '${family}';
  src: url('${f.name}') format('woff2');
  font-weight: 100 900;
  font-style: ${f.name.includes('-Italic') ? 'italic' : 'normal'};
  font-display: swap;
  unicode-range: ${webRange(f.name)};
}`,
    )
    .join('\n')
}

/** The README's `@font-face` snippet, for adopters who copy the web files next to their CSS. */
export function fontFaceSnippet(): string {
  return `${fontFaceRules('Cascivo Sans', FONT_FILES)}

body {
  font-family: 'Cascivo Sans', system-ui, sans-serif;
  font-optical-sizing: auto; /* the default: opsz follows font-size in px (8-48) */
}`
}

export const AXES = {
  wght: { min: 100, max: 900, initial: 400 },
  opsz: { min: 8, max: 48, initial: 14 },
  size: { min: 14, max: 96, initial: 40 },
} as const

export type AxisName = keyof typeof AXES

export function clampAxis(axis: AxisName, value: number): number {
  const { min, max, initial } = AXES[axis]
  if (Number.isNaN(value)) return initial
  return Math.min(max, Math.max(min, Math.round(value)))
}

export interface TesterState {
  wght: number
  opsz: number
  size: number
  italic: boolean
}

export function testerStyle(s: TesterState): Record<string, string> {
  return {
    '--cs-wght': String(clampAxis('wght', s.wght)),
    '--cs-opsz': String(clampAxis('opsz', s.opsz)),
    '--cs-size': `${clampAxis('size', s.size)}px`,
    'font-style': s.italic ? 'italic' : 'normal',
  }
}

export const SAMPLE = 'Signals move fast; the cascade decides.'

export const WEIGHT_STOPS: readonly { value: number; name: string }[] = [
  { value: 100, name: 'Thin' },
  { value: 200, name: 'ExtraLight' },
  { value: 300, name: 'Light' },
  { value: 400, name: 'Regular' },
  { value: 500, name: 'Medium' },
  { value: 600, name: 'SemiBold' },
  { value: 700, name: 'Bold' },
  { value: 800, name: 'ExtraBold' },
  { value: 900, name: 'Black' },
]

export interface ComparedFont {
  name: string
  version: string
  license: string
  scripts: string
  axes: readonly string[]
  hinted: boolean
  since: string
  latin_wght_upright_bytes: number
  latin_wght_italic_bytes: number | null
  codepoints_upright: number
  /** Cascivo only: the same wght-only Latin slice with the hinting dropped, like for like with unhinted fonts. */
  latin_wght_unhinted_upright_bytes?: number | null
  note?: string
}

/** Comparison-table sizes: KB with one decimal (1 KB = 1024 bytes, as the download list). */
export function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function bytesPerCodepoint(bytes: number, codepoints: number): number {
  return Math.round(bytes / codepoints)
}

const AXIS_NAMES: Record<string, string> = { wght: 'weight', opsz: 'optical size' }

/** "Weight, optical size · italic file", "Weight · no italic", "None (static) · italic file". */
export function axesLabel(font: ComparedFont): string {
  const names = font.axes.map((tag) => AXIS_NAMES[tag] ?? tag)
  const axes = names.length === 0 ? 'none (static files)' : names.join(', ')
  const text = `${axes[0]?.toUpperCase() ?? ''}${axes.slice(1)}`
  return `${text} · ${font.latin_wght_italic_bytes === null ? 'no italic' : 'italic file'}`
}

/** Size of a "U+0020-007E,U+00A0" codepoint spec, i.e. how many codepoints were requested. */
export function countCodepoints(spec: string): number {
  return spec.split(',').reduce((total, part) => {
    const [from = '', to = from] = part.replace(/U\+/g, '').split('-')
    return total + (Number.parseInt(to, 16) - Number.parseInt(from, 16) + 1)
  }, 0)
}
