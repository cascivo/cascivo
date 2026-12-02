/** One problem found on a rendered page. */
export interface CheckFinding {
  /** Stable rule id, e.g. `contrast`. */
  rule: string
  /** How serious the finding is. */
  level: 'error' | 'warn'
  /** What is wrong, in one sentence. */
  message: string
  /** CSS selector of the offending element, when there is one. */
  selector?: string
}

/** Options for {@link check}. */
export interface CheckOptions {
  /** Report at most this many findings. */
  max?: number
}

/** What {@link check} found on one page. */
export interface CheckResult {
  /** The URL or file path that was audited. */
  target: string
  /** Findings, most serious first. */
  findings: CheckFinding[]
}

/**
 * Audit a rendered page.
 *
 * @param _target - A URL or a path to an HTML file.
 * @param _options - Limits on the report.
 */
export async function check(_target: string, _options: CheckOptions = {}): Promise<CheckResult> {
  throw new Error('@cascivo/design: check() is not implemented')
}
