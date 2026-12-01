/**
 * The frozen analysis parameters of the P0 gate: the single place they are written down.
 * `analyze` takes them from here and nothing on the command line can change them; a run with other
 * values is `exploratory` and can never set `gatePass`. Change one only before any gate data
 * exists, together with PREREGISTRATION.md.
 */
export const PREREG_PARAMS = Object.freeze({
  /** Bootstrap resamples. */
  iters: 10000,
  /** Non-inferiority margin on pass@1, absolute. */
  margin: 0.1,
  /** The CI lower bound of the cost saving must be at least this. */
  threshold: 0.15,
  /** Two-sided CI level; the non-inferiority tests are one-sided at `alpha`. */
  level: 0.9,
  alpha: 0.05,
  seed: 20260101,
  /** Fail when more bootstrap resamples than this share have an undefined saving. */
  maxDroppedShare: 0.01,
  /** Fail when more than this share of the attempts of any (task, arm, model) cell are infra-errors. */
  infraLimit: 0.1,
})

export type PreregParams = { -readonly [K in keyof typeof PREREG_PARAMS]: number }
