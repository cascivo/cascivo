import { THEMES, type ThemeTokens } from './themes.generated.ts'

/** Theme names `init()` accepts, sorted. */
export const THEME_NAMES: readonly string[] = Object.keys(THEMES).sort()

const q = (value: string): string => JSON.stringify(value)

/**
 * An aesthetic direction chosen for the project, written into `DESIGN.md` as tokens so the
 * build and `check` both read the same decision.
 */
export interface Direction {
  /** Semantic colour name (`accent`, `primary`, `background`, …) to a CSS colour. */
  colors?: Readonly<Record<string, string>>
  /** Font stack for `display` and `heading`, e.g. `Georgia, "Times New Roman", serif`. */
  fontDisplay?: string
  /** Font stack for body, labels and captions. */
  fontBody?: string
  /** The one signature element of the design, in a sentence. */
  signature?: string
  /**
   * The one composition move of the design, in a sentence: the default of the page's genre
   * that it breaks on purpose (asymmetry, scale contrast, a broken grid, overlap, full bleed).
   */
  composition?: string
}

const COLOR = /^(#[0-9a-f]{3,8}|(oklch|oklab|lch|lab|rgb|hsl|hwb|color|color-mix)\([^;{}<>\\]*\))$/i

/** The values end up in YAML, in prose and in a CSS block: one line that cannot leave any of them. */
function clean(label: string, value: string): string {
  const text = value.trim()
  // oxlint-disable-next-line no-control-regex -- control characters are exactly what is refused
  if (text === '' || text.length > 160 || /[;{}<>\\`\u0000-\u001f\u007f]/.test(text)) {
    throw new Error(`${label} must be one line of 1-160 characters without ; { } < > \\ or \``)
  }
  return text
}

/** Validate a direction and drop what is empty. Throws on a value that is not safe to write. */
export function parseDirection(direction: Direction | undefined): Required<Direction> | undefined {
  if (!direction) return undefined
  const colors: Record<string, string> = {}
  for (const [name, value] of Object.entries(direction.colors ?? {})) {
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(name)) {
      throw new Error(`Colour name "${name}" must be lower-case letters, digits and hyphens`)
    }
    const text = clean(`Colour "${name}"`, value)
    if (!COLOR.test(text)) {
      throw new Error(`Colour "${name}" must be a hex or functional CSS colour, got "${text}"`)
    }
    colors[name] = text
  }
  const fontDisplay =
    direction.fontDisplay === undefined ? '' : clean('fontDisplay', direction.fontDisplay)
  const fontBody = direction.fontBody === undefined ? '' : clean('fontBody', direction.fontBody)
  const signature = direction.signature === undefined ? '' : clean('signature', direction.signature)
  const composition =
    direction.composition === undefined ? '' : clean('composition', direction.composition)
  if (Object.keys(colors).length === 0 && !fontDisplay && !fontBody && !signature && !composition) {
    return undefined
  }
  return { colors, fontDisplay, fontBody, signature, composition }
}

/**
 * The `:root` block that applies a direction to a cascivo page: the same values as the front
 * matter, as overrides of the `--cascivo-*` tokens. Empty when there is nothing to override.
 */
export function directionCss(direction: Direction | undefined): string {
  const d = parseDirection(direction)
  if (!d) return ''
  const lines = Object.entries(d.colors).map(([k, v]) => `  --cascivo-color-${k}: ${v};`)
  if (d.fontDisplay) lines.push(`  --cascivo-font-display: ${d.fontDisplay};`)
  if (d.fontBody) lines.push(`  --cascivo-font-sans: ${d.fontBody};`)
  return lines.length === 0 ? '' : [':root {', ...lines, '}'].join('\n')
}

/** Typography steps set in the display face. */
const DISPLAY_STEPS = new Set(['display', 'heading'])

function frontMatter(theme: string, t: ThemeTokens, d: Required<Direction> | undefined): string[] {
  const lines = [
    '---',
    'version: alpha',
    `name: ${q(`cascivo ${theme}`)}`,
    `description: ${q(`Design tokens of the cascivo "${theme}" theme. Rules for building pages with them follow.`)}`,
    'colors:',
  ]
  // Overrides keep the theme's order; new names follow.
  for (const [k, v] of Object.entries({ ...t.colors, ...d?.colors })) lines.push(`  ${k}: ${q(v)}`)
  lines.push('typography:')
  const body = d?.fontBody || t.font
  const display = d?.fontDisplay || body
  for (const [k, v] of Object.entries(t.typography)) {
    lines.push(
      `  ${k}:`,
      `    fontFamily: ${q(DISPLAY_STEPS.has(k) ? display : body)}`,
      `    fontSize: ${q(v.fontSize)}`,
      `    fontWeight: ${v.fontWeight}`,
      `    lineHeight: ${v.lineHeight}`,
    )
  }
  lines.push('rounded:')
  for (const [k, v] of Object.entries(t.rounded)) lines.push(`  ${k}: ${q(v)}`)
  lines.push('spacing:')
  // Quoted keys: a bare `1:` is a YAML integer key, and the spec's token names are strings.
  for (const [k, v] of Object.entries(t.spacing)) lines.push(`  ${q(k)}: ${q(v)}`)
  lines.push('motion:')
  for (const [k, v] of Object.entries(t.motion)) {
    lines.push(
      `  ${k}:`,
      `    duration: ${q(v.duration)}`,
      `    timingFunction: ${q(v.timingFunction)}`,
    )
  }
  lines.push('---')
  return lines
}

/**
 * The DESIGN.md text for `theme`: Google's DESIGN.md format (YAML front matter with the
 * tokens, then prose in the spec's section order, ending in Do's and Don'ts). Pure: the same
 * theme and direction give the same text.
 *
 * @param theme - The cascivo theme the token values come from.
 * @param direction - Chosen colours, font stacks and signature element, laid over the theme.
 */
export function renderDesignMd(theme: string, direction?: Direction): string {
  const tokens = THEMES[theme]
  if (!tokens) {
    throw new Error(`Unknown theme "${theme}". Use one of: ${THEME_NAMES.join(', ')}.`)
  }
  const d = parseDirection(direction)
  const css = directionCss(direction)
  const fontBody = d?.fontBody || tokens.font
  const fontDisplay = d?.fontDisplay || fontBody
  const directionLines = d
    ? [
        '',
        `**Direction.** This project has a chosen look; the tokens above already hold it.${d.signature ? ` Signature element: ${d.signature}. Use it once, where it counts.` : ''}${d.composition ? ` Composition move: ${d.composition}. The plan's slots fix what the page says and in what order; this move decides how it is laid out.` : ''}`,
        ...(css
          ? ['', 'Put this in the page stylesheet, after the theme:', '', '```css', css, '```']
          : []),
      ]
    : []
  const body = [
    '',
    `<!-- Written by \`cascivo design init --theme ${theme}\`. Edit freely; re-run with --force to reset. -->`,
    '',
    '## Overview',
    '',
    `This project uses cascivo: React components styled with layered CSS and design tokens. The values above are the \`${theme}\` theme (\`data-theme="${theme}"\`)${d ? ' with this project’s direction laid over it' : ''}. Before writing a page, run \`npx cascivo design plan "<brief>"\` for its structure; after, \`npx cascivo design check <url>\`.`,
    ...directionLines,
    '',
    '## Colors',
    '',
    'Semantic names, OKLCH values. `primary` is the one main action per view, `accent` the one highlight, `destructive` only what deletes. Text on `primary` uses `on-primary`. In CSS, write `var(--cascivo-color-<name>)`; other themes remap the names, so never copy a value.',
    '',
    '## Typography',
    '',
    `${fontDisplay === fontBody ? `One family (${fontBody})` : `Two families: ${fontDisplay} for display and headings, ${fontBody} for the rest,`} on a fixed scale. One \`display\` or h1 per page; headings descend without skipping a level. Body text runs 45–75 characters per line. No sizes between steps.`,
    '',
    '## Layout',
    '',
    'Spacing comes from the scale above (`gap={4}` is 1rem). Mobile-first from 320px; breakpoints only at 30rem, 40rem, 64rem and 80rem, container queries preferred. Coarse-pointer targets are at least 44px. Use logical properties so RTL works.',
    '',
    '## Elevation & Depth',
    '',
    'Flat by default. Separate regions with `border` first; shadows are for things that float (menus, dialogs, popovers).',
    '',
    '## Shapes',
    '',
    'Controls use `rounded.md`, surfaces `rounded.lg`, pills `rounded.full`. The theme owns radii: never hard-code one.',
    '',
    '## Motion',
    '',
    '`fast` for hover and press, `base` for things that open, `slow` for whole-region changes. Animate to explain a change of state, not to decorate an entrance. Everything stops under `prefers-reduced-motion`.',
    '',
    "## Do's and Don'ts",
    '',
    '- Do design the empty, loading and error state of every data region, not only the full one.',
    '- Do keep one primary action per view and give every control an accessible name.',
    '- Do take components from the registry (`npx cascivo add <name>`) and check props before use.',
    '- Do put custom CSS in `@layer cascivo.override`.',
    '',
    'Banned, because they mark a page as machine-made:',
    '',
    '- Don’t fill a section with a generic grid of three identical icon cards.',
    '- Don’t put a small uppercase eyebrow label above every heading.',
    '- Don’t fade-and-slide every block up on scroll; no default entrance motion.',
    '- Don’t hard-code colours (`#fff`, `rgb()`, `oklch()`): use the tokens.',
    '- Don’t write raw `px` for spacing, type or radii: use the scales.',
    '- Don’t add gradient text, glow, or a purple-to-blue gradient as decoration.',
    '- Don’t wrap everything in a card, or nest cards.',
    '- Don’t centre body text or long lists.',
    '- Don’t use emoji as icons; use `@cascivo/icons`.',
    '- Don’t write filler copy ("Unlock the power of…", "Seamless", "Elevate").',
    '- Don’t hide content on small screens; move it to a drawer, sheet or disclosure.',
    '',
  ]
  return [...frontMatter(theme, tokens, d), ...body].join('\n')
}
