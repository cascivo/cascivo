import { CATEGORIES } from './score.ts'
import type { Finding, Score } from './types.ts'

/** The fields {@link formatCheck} reads; `check()`'s result satisfies it. */
export interface Formattable {
  target: string
  score: Score
  findings: readonly Finding[]
}

/** Default cap on reported findings: the worst twenty are what an agent can act on. */
export const DEFAULT_MAX = 20

/** Off-scale values listed per rule in text output; `--json` has them all. */
export const VALUES_MAX = 8

const SELECTOR_MAX = 48

const clip = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

/** One finding as `level rule selector ×N — message → fix`. */
export function formatFinding(f: Finding): string {
  const where = f.selector ? ` ${clip(f.selector, SELECTOR_MAX)}` : ''
  const times = f.count > 1 ? ` ×${f.count}` : ''
  if (f.values && f.values.length > 0) {
    const shown = f.values
      .slice(0, VALUES_MAX)
      .map((v) => `${v.value} → ${v.fix}${v.count > 1 ? ` ×${v.count}` : ''}`)
    const more = f.values.length - VALUES_MAX
    if (more > 0) shown.push(`+${more} more (--json)`)
    return `${f.level} ${f.rule} ×${f.count} — ${f.message}: ${shown.join('; ')}`
  }
  return `${f.level} ${f.rule}${where}${times} — ${f.message} → ${f.fix}`
}

/**
 * Render a check as compact text: a score line, then one line per finding.
 *
 * Built for an agent's context window: no headers, no blank lines, nothing repeated.
 *
 * @param result - What `check()` returned.
 * @param max - Report at most this many findings (default 20).
 */
export function formatCheck(result: Formattable, max: number = DEFAULT_MAX): string {
  const errors = result.findings.filter((f) => f.level === 'error').length
  const warnings = result.findings.length - errors
  const parts = CATEGORIES.map((c) => `${c} ${result.score.categories[c]}`).join(' · ')
  const lines = [
    `score ${result.score.total}/100 — ${parts} — ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`,
  ]
  for (const f of result.findings.slice(0, max)) lines.push(formatFinding(f))
  const hidden = result.findings.length - max
  if (hidden > 0) lines.push(`… ${hidden} more (raise --max, or --json for all)`)
  return lines.join('\n')
}
