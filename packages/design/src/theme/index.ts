/** A theme derived from one seed colour. */
export interface ThemeResult {
  /** The seed colour, normalized to `#rrggbb`. */
  seed: string
  /** The theme as a CSS stylesheet. */
  css: string
}

/**
 * Derive a full theme from one seed colour.
 *
 * @param _seed - A hex colour, e.g. `#0079bf`.
 */
export function theme(_seed: string): ThemeResult {
  throw new Error('@cascivo/design: theme() is not implemented')
}
