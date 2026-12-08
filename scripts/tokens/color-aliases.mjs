/**
 * The one canonical/alias map for overlapping colour names (#7, #344).
 *
 * An entry here is a promise: the alias is declared as exactly `var(<canonical>)` in
 * `@cascivo/tokens` (the `:root, [data-theme]` alias block) and in every shipped theme, so
 * overriding the canonical name re-themes every alias. `scripts/checks/color-aliases.test.ts`
 * holds the CSS to that promise; the token manifest, the catalog (and so MCP `get_tokens`)
 * and `style-contract.json` read their alias flags from here.
 *
 * Key = alias, value = canonical.
 */
export const COLOR_ALIASES = {
  '--cascivo-color-bg': '--cascivo-color-background',
  '--cascivo-color-bg-subtle': '--cascivo-color-surface',
  '--cascivo-color-text': '--cascivo-color-foreground',
  '--cascivo-color-primary-content': '--cascivo-color-primary-fg',
  '--cascivo-color-accent-content': '--cascivo-color-text-on-accent',
  '--cascivo-color-destructive-content': '--cascivo-color-text-on-destructive',
}

/**
 * Look-alike pairs that are NOT aliases: the shipped themes give them different values, so
 * aliasing one to the other would change rendered colours. Each stays its own token; an
 * override has to set both. Key = token, value = why it is independent.
 */
export const INDEPENDENT_COLORS = {
  '--cascivo-color-accent-foreground':
    'Manual on-accent colour. Equals the static fallback of `text-on-accent` in every theme, but `text-on-accent` upgrades to `contrast-color(accent)` where supported.',
  '--cascivo-color-primary':
    'Filled-action colour. Monochrome in light, dark, corporate, midnight and night; points at `accent` in the other themes.',
  '--cascivo-color-error':
    'Validation error. Differs from `destructive` in light, warm, cyberpunk and pastel.',
  '--cascivo-color-foreground-muted':
    'Differs from `text-muted` in every theme (text-muted is tuned for AA on tinted surfaces).',
  '--cascivo-color-success-content':
    'Text ON a success fill (light). `success-foreground` is success-coloured text (dark).',
  '--cascivo-color-warning-content':
    'Text ON a warning fill. `warning-foreground` is warning-coloured text.',
  '--cascivo-color-destructive-foreground':
    'Destructive-coloured text. `destructive-content` / `text-on-destructive` is text ON a destructive fill.',
  '--cascivo-color-accent-text':
    'Accent used as type. A darker step than `accent` in warm, pastel and brutalist (contrast).',
  '--cascivo-color-surface-raised':
    'Points at `surface` in light themes and `surface-2` in dark ones.',
  '--cascivo-color-surface-overlay': 'Points at `background`, `surface` or white, per theme.',
  '--cascivo-color-focus-ring':
    'Equals `accent` in most themes; a separate hue in light, cyberpunk, brutalist, arcade and night.',
}
