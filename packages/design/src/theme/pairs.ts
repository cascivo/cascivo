/**
 * Which colours are read against which. The generator tunes these pairs and the tests
 * assert them, from the same list.
 */

export const SURFACES = [
  '--cascivo-color-background',
  '--cascivo-color-surface',
  '--cascivo-color-surface-2',
] as const

/** Inks that are read as text on any of the three surfaces. */
export const TEXT_ON_SURFACES = [
  '--cascivo-color-foreground',
  '--cascivo-color-foreground-muted',
  '--cascivo-color-text-subtle',
  '--cascivo-color-text-muted',
  '--cascivo-color-accent-text',
  '--cascivo-color-accent-text-hover',
  '--cascivo-color-success-foreground',
  '--cascivo-color-warning-foreground',
  '--cascivo-color-destructive-foreground',
  '--cascivo-color-info-foreground',
] as const

/** A label colour and every fill it is painted on. */
export const FILLS: readonly (readonly [content: string, ...fills: string[]])[] = [
  [
    '--cascivo-color-text-on-accent',
    '--cascivo-color-accent',
    '--cascivo-color-accent-hover',
    '--cascivo-color-accent-active',
  ],
  [
    '--cascivo-color-primary-fg',
    '--cascivo-color-primary',
    '--cascivo-color-primary-hover',
    '--cascivo-color-primary-active',
  ],
  [
    '--cascivo-color-text-on-destructive',
    '--cascivo-color-destructive',
    '--cascivo-color-destructive-hover',
  ],
  ['--cascivo-color-info-content', '--cascivo-color-info'],
  ['--cascivo-color-success-content', '--cascivo-color-success'],
  ['--cascivo-color-warning-content', '--cascivo-color-warning'],
  ['--cascivo-color-error-content', '--cascivo-color-error'],
  [
    '--cascivo-color-secondary-content',
    '--cascivo-color-secondary',
    '--cascivo-color-secondary-hover',
  ],
]

/** Status inks on their own tinted backgrounds (an alert's text on its wash). */
export const TINTS: readonly (readonly [ink: string, wash: string])[] = [
  ['--cascivo-color-success-foreground', '--cascivo-color-success-subtle'],
  ['--cascivo-color-warning-foreground', '--cascivo-color-warning-subtle'],
  ['--cascivo-color-destructive-foreground', '--cascivo-color-destructive-subtle'],
  ['--cascivo-color-info-foreground', '--cascivo-color-info-subtle'],
  ['--cascivo-color-accent-text', '--cascivo-color-accent-subtle'],
]

/**
 * Every text/surface pair the generated theme guarantees at WCAG AA (4.5:1).
 * Exported so the tests assert against the list the generator works from.
 */
export const CONTRAST_PAIRS: readonly (readonly [fg: string, bg: string])[] = [
  ...TEXT_ON_SURFACES.flatMap((fg) => SURFACES.map((bg) => [fg, bg] as const)),
  ...FILLS.flatMap(([content, ...fills]) => fills.map((bg) => [content, bg] as const)),
  ...TINTS,
]
