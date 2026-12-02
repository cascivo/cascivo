/** Output formats {@link plan} can emit: `.cv` text or a ViewConfig JSON document. */
export type PlanFormat = 'cv' | 'view'

/** Options for {@link plan}. */
export interface PlanOptions {
  /** Output format. */
  format?: PlanFormat
}

/** A page plan derived from a brief. */
export interface PlanResult {
  /** Id of the page archetype the brief was matched to. */
  archetype: string
  /** Format of `output`. */
  format: PlanFormat
  /** The plan itself, in `format`. */
  output: string
}

/**
 * Turn a brief into a page plan. Deterministic: the same brief gives the same plan.
 *
 * @param _brief - What the page is for, in plain words.
 * @param _options - Output settings.
 */
export function plan(_brief: string, _options: PlanOptions = {}): PlanResult {
  throw new Error('@cascivo/design: plan() is not implemented')
}
