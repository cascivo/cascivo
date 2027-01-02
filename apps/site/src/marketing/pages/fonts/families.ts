// Framework-free: `scripts/fonts/sync-site.ts` and `scripts/checks/font-site-sync.test.ts` load
// this module directly under node, so its one value import is framework-free too and keeps its `.ts`.
import { fontFaceRules, type FontFile } from '../cascivo-sans/data.ts'

export type FamilyId = 'mono' | 'serif' | 'condensed'

export interface FontFamily {
  id: FamilyId | 'math'
  /** "Cascivo Mono" — the CSS family name and the page title. */
  name: string
  route: string
  /** Fallback stack after the family name. */
  fallback: string
  tagline: string
  /** One-sentence hero text; also the hub card text. */
  summary: string
  points: readonly string[]
  files: readonly FontFile[]
}

function files(id: FamilyId, Name: string, italic = false): readonly FontFile[] {
  const face = (name: string, kind: 'web' | 'desktop', label: string): FontFile => ({
    name,
    source: `fonts/cascivo-${id}/fonts/${name}`,
    kind,
    label,
  })
  const styles = italic
    ? [
        ['', 'Upright'],
        ['-Italic', 'Italic'],
      ]
    : [['', 'Upright']]
  return [
    ...styles.map(([suffix, style]) =>
      face(
        `Cascivo${Name}${suffix}-Latin[opsz,wght].woff2`,
        'web',
        `${style} — variable WOFF2, Latin`,
      ),
    ),
    ...styles.map(([suffix, style]) =>
      face(
        `Cascivo${Name}${suffix}-Symbols[opsz,wght].woff2`,
        'web',
        `${style} — variable WOFF2, symbols`,
      ),
    ),
    ...styles.map(([suffix, style]) =>
      face(
        `Cascivo${Name}${suffix}[opsz,wght].woff2`,
        'web',
        `${style} — variable WOFF2, all scripts`,
      ),
    ),
    ...styles.map(([suffix, style]) =>
      face(
        `Cascivo${Name}${suffix}[opsz,wght].ttf`,
        'desktop',
        `${style} — variable TTF, all scripts`,
      ),
    ),
  ]
}

export const FAMILIES: readonly FontFamily[] = [
  {
    id: 'mono',
    name: 'Cascivo Mono',
    route: '/cascivo-mono',
    fallback: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
    tagline: 'Code and data',
    summary:
      'A monospaced variable font for code, tables and terminals. Weight 100–900, optical size 8–48, upright and italic.',
    points: [
      'One advance width at every weight, so columns stay aligned when a line turns bold.',
      'The same weight and optical-size axes as Cascivo Sans, in a single variable file.',
      'Set it site-wide from the “Aa” menu in the header.',
    ],
    files: files('mono', 'Mono', true),
  },
  {
    id: 'serif',
    name: 'Cascivo Serif',
    route: '/cascivo-serif',
    fallback: "ui-serif, Georgia, Cambria, 'Times New Roman', serif",
    tagline: 'Reading and headings',
    summary:
      'A slab-bracket serif variable font for long reading and headings. Weight 100–900, optical size 8–48, upright and italic.',
    points: [
      'Built on the same skeleton and character set as Cascivo Sans, with serifs added by rule.',
      'Optical size opens the letters at small sizes and tightens them for display.',
      'Set it site-wide from the “Aa” menu in the header.',
    ],
    files: files('serif', 'Serif', true),
  },
  {
    id: 'condensed',
    name: 'Cascivo Condensed',
    route: '/cascivo-condensed',
    fallback: "'Arial Narrow', ui-sans-serif, system-ui, sans-serif",
    tagline: 'Tight spaces',
    summary:
      'A condensed sans variable font for dense tables, labels and headlines. Weight 100–900, optical size 8–48, upright and italic.',
    points: [
      'About four fifths of the width of Cascivo Sans at every weight, measured on a–z and A–Z.',
      'Counters stay open at Black and at small optical sizes.',
      'Set it site-wide from the “Aa” menu in the header.',
    ],
    files: files('condensed', 'Condensed', true),
  },
]

/**
 * Cascivo Math, apart from FAMILIES: it is set on `<math>` only, so the header picker, the type tester
 * and the split into three web files do not apply to it. Page: MathPage.tsx.
 */
export const MATH: FontFamily = {
  id: 'math',
  name: 'Cascivo Math',
  route: '/cascivo-math',
  // Letters and figures come from Sans; `math` is the browser's own formula font.
  fallback: "'Cascivo Sans', math",
  tagline: 'Formulas',
  summary:
    'The signs of formulas for MathML, drawn to match Cascivo Sans. Weight 100–900, optical size 8–48.',
  points: [
    'The browser lays the formula out. No script runs, and the text stays selectable and readable by screen readers.',
    'Roots, brackets, arrows and braces grow with what they hold, and ∑ and ∫ have a larger display form.',
    'Upright letters and figures come from Cascivo Sans, so a formula matches the text around it.',
    'The file is downloaded only by pages that show a formula.',
  ],
  files: [
    {
      name: 'CascivoMath[opsz,wght].woff2',
      source: 'fonts/cascivo-math/fonts/CascivoMath[opsz,wght].woff2',
      kind: 'web',
      label: 'Variable WOFF2, signs and italic letters',
    },
    {
      name: 'CascivoMath[opsz,wght].ttf',
      source: 'fonts/cascivo-math/fonts/CascivoMath[opsz,wght].ttf',
      kind: 'desktop',
      label: 'Variable TTF, with the letters of Cascivo Sans',
    },
  ],
}

/** Every family the site serves files for, besides Sans. */
export const SERVED_FAMILIES: readonly FontFamily[] = [...FAMILIES, MATH]

export function familyById(id: FamilyId): FontFamily {
  const family = FAMILIES.find((f) => f.id === id)
  if (!family) throw new Error(`no font family ${id}`)
  return family
}

export const familyBase = (f: FontFamily): string => `/fonts/cascivo-${f.id}/`

/** Same URL spelling as `@font-face` url() requests — see downloadHref in cascivo-sans/data. */
export function familyHref(f: FontFamily, name: string): string {
  return encodeURI(familyBase(f) + name)
}

export function familyCssFamily(f: FontFamily): string {
  return `'${f.name}', ${f.fallback}`
}

const isItalic = (file: FontFile): boolean => file.name.includes('-Italic')

export const hasItalic = (f: FontFamily): boolean => f.files.some(isItalic)

export function familySnippet(f: FontFamily): string {
  return `${fontFaceRules(f.name, f.files)}

body {
  font-family: '${f.name}', ${f.fallback};
  font-optical-sizing: auto; /* the default: opsz follows font-size in px (8-48) */
}`
}

/**
 * The token is what `Prose` sets `<math>` in. Not `fontFaceRules`: its unicode-range leaves out the space,
 * and a browser then does not treat the font as the first one and ignores its MATH table.
 */
export const MATH_SNIPPET = `@font-face {
  font-family: '${MATH.name}';
  src: url('CascivoMath[opsz,wght].woff2') format('woff2');
  font-weight: 100 900;
  font-display: swap;
}

:root {
  --cascivo-font-math: '${MATH.name}', ${MATH.fallback};
}

math {
  font-family: var(--cascivo-font-math); /* Cascivo Math has to come first */
  font-weight: inherit; /* browsers reset it, so a formula in bold text stays regular */
}`
