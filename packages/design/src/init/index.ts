import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { renderDesignMd } from './render.ts'

/** Options for {@link init}. */
export interface InitOptions {
  /** Project directory to write into. Defaults to the current working directory. */
  cwd?: string
  /** Theme whose token values go into the front matter. Defaults to `light`. */
  theme?: string
  /** Replace an existing `DESIGN.md`. Without it an existing file is never touched. */
  force?: boolean
}

/** What {@link init} did. */
export interface InitResult {
  /** Absolute path of the `DESIGN.md` file. */
  path: string
  /** `false` when a file was already there and was left alone. */
  written: boolean
  /** The theme the tokens came from. */
  theme: string
}

/**
 * Write a `DESIGN.md` for the project, in Google's DESIGN.md format: the theme's tokens as
 * YAML front matter, then the rules for building pages with them.
 *
 * @param options - Where to write, which theme, and whether to replace an existing file.
 * @throws When `theme` is not a cascivo theme. Nothing is written.
 */
export async function init(options: InitOptions = {}): Promise<InitResult> {
  const theme = options.theme ?? 'light'
  // Rendered first: an unknown theme must fail before the file system is looked at.
  const text = renderDesignMd(theme)
  const path = resolve(options.cwd ?? process.cwd(), 'DESIGN.md')
  if (existsSync(path) && options.force !== true) return { path, written: false, theme }
  await writeFile(path, text)
  return { path, written: true, theme }
}
