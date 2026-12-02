/** Options for {@link init}. */
export interface InitOptions {
  /** Project directory to write into. Defaults to the current working directory. */
  cwd?: string
}

/** What {@link init} did. */
export interface InitResult {
  /** Absolute path of the `DESIGN.md` file. */
  path: string
  /** `false` when a file was already there and was left alone. */
  written: boolean
}

/**
 * Write a `DESIGN.md` for the project.
 *
 * @param _options - Where to write.
 */
export async function init(_options: InitOptions = {}): Promise<InitResult> {
  throw new Error('@cascivo/design: init() is not implemented')
}
