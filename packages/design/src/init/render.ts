import { THEMES, type ThemeTokens } from './themes.generated.ts'

/** Theme names `init()` accepts, sorted. */
export const THEME_NAMES: readonly string[] = Object.keys(THEMES).sort()

const q = (value: string): string => JSON.stringify(value)

function frontMatter(theme: string, t: ThemeTokens): string[] {
  const lines = [
    '---',
    'version: alpha',
    `name: ${q(`cascivo ${theme}`)}`,
    `description: ${q(`Design tokens of the cascivo "${theme}" theme. Rules for building pages with them follow.`)}`,
    'colors:',
  ]
  for (const [k, v] of Object.entries(t.colors)) lines.push(`  ${k}: ${q(v)}`)
  lines.push('typography:')
  for (const [k, v] of Object.entries(t.typography)) {
    lines.push(
      `  ${k}:`,
      `    fontFamily: ${q(t.font)}`,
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
 * theme gives the same text.
 */
export function renderDesignMd(theme: string): string {
  const tokens = THEMES[theme]
  if (!tokens) {
    throw new Error(`Unknown theme "${theme}". Use one of: ${THEME_NAMES.join(', ')}.`)
  }
  const body = [
    '',
    `<!-- Written by \`cascivo design init --theme ${theme}\`. Edit freely; re-run with --force to reset. -->`,
    '',
    '## Overview',
    '',
    `This project uses cascivo: React components styled with layered CSS and design tokens. The values above are the \`${theme}\` theme (\`data-theme="${theme}"\`). Before writing a page, run \`npx cascivo design plan "<brief>"\` for its structure; after, \`npx cascivo design check <url>\`.`,
    '',
    '## Colors',
    '',
    'Semantic names, OKLCH values. `primary` is the one main action per view, `accent` the one highlight, `destructive` only what deletes. Text on `primary` uses `on-primary`. In CSS, write `var(--cascivo-color-<name>)`; other themes remap the names, so never copy a value.',
    '',
    '## Typography',
    '',
    `One family (${tokens.font}) on a fixed scale. One \`display\` or h1 per page; headings descend without skipping a level. Body text runs 45–75 characters per line. No sizes between steps.`,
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
  return [...frontMatter(theme, tokens), ...body].join('\n')
}
