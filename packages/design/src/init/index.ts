import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { directionCss, renderDesignMd, type Direction } from './render.ts'

export { directionCss } from './render.ts'
export type { Direction } from './render.ts'

/** Options for {@link init}. */
export interface InitOptions {
  /** Project directory to write into. Defaults to the current working directory. */
  cwd?: string
  /** Theme whose token values go into the front matter. Defaults to `light`. */
  theme?: string
  /** Replace an existing `DESIGN.md`. Without it an existing file is never touched. */
  force?: boolean
  /**
   * A chosen aesthetic direction (colours, font stacks, signature element) to write over the
   * theme's tokens, so the look is decided once and recorded before anything is built.
   */
  direction?: Direction
}

/** What {@link init} did. */
export interface InitResult {
  /** Absolute path of the `DESIGN.md` file. */
  path: string
  /** `false` when a file was already there and was left alone. */
  written: boolean
  /** The theme the tokens came from. */
  theme: string
  /** With a direction: the `:root` block that applies it to a page. Absent without one. */
  css?: string
}

/**
 * Write a `DESIGN.md` for the project, in Google's DESIGN.md format: the theme's tokens as
 * YAML front matter, then the rules for building pages with them.
 *
 * @param options - Where to write, which theme, and whether to replace an existing file.
 * @throws When `theme` is not a cascivo theme or a direction value is not safe to write.
 *   Nothing is written.
 */
export async function init(options: InitOptions = {}): Promise<InitResult> {
  const theme = options.theme ?? 'light'
  // Rendered first: an unknown theme must fail before the file system is looked at.
  const text = renderDesignMd(theme, options.direction)
  const css = directionCss(options.direction)
  const extra = css === '' ? {} : { css }
  const path = resolve(options.cwd ?? process.cwd(), 'DESIGN.md')
  if (existsSync(path) && options.force !== true) return { path, written: false, theme, ...extra }
  await writeFile(path, text)
  return { path, written: true, theme, ...extra }
}
