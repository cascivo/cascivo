import { BASELINE_ARM, GRADE_ARMS, GRADE_TASKS, TREATMENT_ARM } from './grade-config.ts'
import type { GradeResult } from './grade-run.ts'
import {
  GRADE_ITERS,
  GRADE_SEED,
  decide,
  summariseArm,
  type ArmSummary,
  type Decision,
  type GradedAttempt,
  type Interval,
} from './grade-stats.ts'

export interface CostEntry {
  cost_usd: number
  tokens: number
}
export type CostsMap = Record<string, CostEntry>

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const nonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** Parses the costs file at the boundary; names the first bad branch/field. */
export function parseCosts(raw: unknown): CostsMap {
  if (!isRecord(raw)) throw new Error('costs: expected an object keyed by branch')
  const out: CostsMap = {}
  for (const [branch, v] of Object.entries(raw)) {
    if (!isRecord(v)) throw new Error(`costs["${branch}"]: expected { cost_usd, tokens }`)
    const cost = v['cost_usd']
    const tokens = v['tokens']
    if (!nonNeg(cost)) throw new Error(`costs["${branch}"].cost_usd: expected a number >= 0`)
    if (!nonNeg(tokens)) throw new Error(`costs["${branch}"].tokens: expected a number >= 0`)
    out[branch] = { cost_usd: cost, tokens }
  }
  return out
}

/** A graded branch with no cost entry is an error, listed up front; costs are never guessed. */
export function toAttempts(results: readonly GradeResult[], costs: CostsMap): GradedAttempt[] {
  const missing = results.filter((r) => costs[r.branch] === undefined).map((r) => r.branch)
  if (missing.length > 0)
    throw new Error(
      `missing cost entries for ${missing.length} branch(es):\n  ${missing.join('\n  ')}`,
    )
  return results.map((r) => ({
    arm: r.arm,
    task: r.task,
    pass: r.status === 'pass',
    // An infra-error is our failure, not the arm's spend.
    cost: r.status === 'infra-error' ? 0 : (costs[r.branch]?.cost_usd ?? 0),
  }))
}

export interface Report {
  exploratory: true
  seed: number
  iters: number
  arms: ArmSummary[]
  /** `incomplete` unless every arm x task x attempt 1..3 is present exactly once. */
  decision: Decision | 'incomplete'
  /** The commit whose EVAL files graded the run; null when not recorded. */
  baseSha: string | null
  results: GradeResult[]
  notes: string[]
}

const ATTEMPTS = [1, 2, 3]

/** Notes for missing or duplicated attempts, per arm x task. Empty means all 24 are present once. */
function completenessNotes(results: readonly GradeResult[]): string[] {
  const notes: string[] = []
  for (const arm of GRADE_ARMS)
    for (const task of GRADE_TASKS) {
      const got = results.filter((r) => r.arm === arm && r.task === task).map((r) => r.n)
      const missing = ATTEMPTS.filter((n) => !got.includes(n))
      const dups = ATTEMPTS.filter((n) => got.filter((g) => g === n).length > 1)
      if (missing.length > 0)
        notes.push(`${arm} / ${task}: missing attempt ${missing.join(', ')} (expected 1..3)`)
      for (const n of dups) notes.push(`${arm} / ${task}: duplicate attempt ${n}`)
    }
  return notes
}

export function buildReport(
  results: readonly GradeResult[],
  costs: CostsMap,
  opts: { baseSha?: string } = {},
): Report {
  const attempts = toAttempts(results, costs)
  const names = [...new Set(attempts.map((a) => a.arm))].sort()
  const arms = names.map((a) => summariseArm(a, attempts))
  const t = arms.find((a) => a.arm === TREATMENT_ARM)
  const b = arms.find((a) => a.arm === BASELINE_ARM)
  const notes: string[] = []
  for (const a of arms) {
    for (const t of a.tasks)
      if (t.passes === 0) notes.push(`${a.arm} / ${t.task}: zero passes in ${t.attempts} attempts`)
    if (a.costPerPass.dropped > 0)
      notes.push(
        `${a.arm}: ${a.costPerPass.dropped} of ${a.costPerPass.iters} cost-per-pass resamples had no pass and were dropped`,
      )
    if (a.medianPassCost.dropped > 0)
      notes.push(
        `${a.arm}: ${a.medianPassCost.dropped} of ${a.medianPassCost.iters} median-cost resamples had no pass and were dropped`,
      )
  }
  for (const r of results) {
    if (r.tampered) notes.push(`${r.branch}: TAMPERED (${r.detail ?? ''}); counted as failure`)
    else if (r.status === 'infra-error')
      notes.push(
        `${r.branch}: infra-error (${r.detail ?? 'unknown'}); counted as failure at cost 0`,
      )
  }
  const gaps = completenessNotes(results)
  notes.push(...gaps)
  if (t === undefined || b === undefined)
    notes.push(`decision not computed: needs both ${TREATMENT_ARM} and ${BASELINE_ARM} attempts`)
  else if (gaps.length > 0) notes.push('decision not computed: the run is incomplete')
  return {
    exploratory: true,
    seed: GRADE_SEED,
    iters: GRADE_ITERS,
    arms,
    decision: t !== undefined && b !== undefined && gaps.length === 0 ? decide(t, b) : 'incomplete',
    baseSha: opts.baseSha ?? null,
    results: [...results],
    notes,
  }
}

/** Infinity/NaN have no JSON form; they become null rather than a misleading number. */
export function reportJson(report: Report): string {
  return JSON.stringify(
    report,
    (_k, v: unknown) => (typeof v === 'number' && !Number.isFinite(v) ? null : v),
    2,
  )
}

const usd = (v: number) => (Number.isFinite(v) ? `$${v.toFixed(2)}` : 'n/a')
const pct = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(0)}%` : 'n/a')
const ci = (i: Interval, f: (v: number) => string) => `${f(i.point)} [${f(i.lo)}, ${f(i.hi)}]`

export function renderMarkdown(report: Report): string {
  const out: string[] = [
    '# Session run report',
    '',
    'EXPLORATORY: Claude-only, small n (4 tasks x 2 arms x 3 attempts); not a gate',
    '',
    `Base commit: ${report.baseSha ?? 'not recorded'}`,
    '',
    `Bootstrap: seed ${report.seed}, ${report.iters} resamples within task, 90% percentile intervals.`,
    '',
  ]
  for (const a of report.arms) {
    out.push(
      `## Arm: ${a.arm}`,
      '',
      '| Metric | Estimate [90% CI] |',
      '| --- | --- |',
      `| Attempts / passes | ${a.attempts} / ${a.passes} |`,
      `| Pass rate | ${ci(a.passRate, pct)} |`,
      `| Median cost per passing app | ${ci(a.medianPassCost, usd)} |`,
      `| Cost per pass (all attempts / passes) | ${ci(a.costPerPass, usd)} |`,
      `| Total cost | ${usd(a.totalCost)} |`,
      '',
      '| Task | Attempts | Passes | Pass rate | Median pass cost | Cost per pass |',
      '| --- | --- | --- | --- | --- | --- |',
      ...a.tasks.map(
        (t) =>
          `| ${t.task} | ${t.attempts} | ${t.passes} | ${pct(t.passRate)} | ${usd(t.medianPassCost)} | ${usd(t.costPerPass)} |`,
      ),
      '',
    )
  }
  out.push('## Decision criteria (pre-stated)', '')
  if (report.decision === 'incomplete')
    out.push('Not computed: the run is incomplete (see notes).', '')
  else {
    out.push(
      '| Criterion | Value | Threshold | Result |',
      '| --- | --- | --- | --- |',
      ...report.decision.criteria.map(
        (c) =>
          `| ${c.name}: ${c.detail} | ${c.name.startsWith('tasks') ? c.value : pct(c.value)} | ${c.name.startsWith('tasks') ? `>= ${c.threshold}` : pct(c.threshold)} | ${c.pass ? 'PASS' : 'FAIL'} |`,
      ),
      '',
      '| Task | livo cost per pass | baseline cost per pass | livo cheaper |',
      '| --- | --- | --- | --- |',
      ...report.decision.taskWins.map(
        (w) => `| ${w.task} | ${usd(w.treatment)} | ${usd(w.baseline)} | ${w.win ? 'yes' : 'no'} |`,
      ),
      '',
      `Verdict: ${report.decision.verdict}`,
      '',
    )
  }
  out.push(
    '## Notes',
    '',
    ...(report.notes.length === 0 ? ['None.'] : report.notes.map((n) => `- ${n}`)),
    '',
  )
  return out.join('\n')
}
