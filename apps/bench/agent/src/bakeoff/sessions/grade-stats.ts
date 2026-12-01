/**
 * Statistics for the exploratory session run. Same conventions as the pre-registered bake-off
 * (../stats.ts): seeded percentile bootstrap, infra-errors cost 0 and count as failures. Nothing
 * here is a gate; it summarises a handful of attempts.
 */
import { mulberry32, median } from '../stats.ts'
import { BASELINE_ARM, TREATMENT_ARM } from './grade-config.ts'

export const GRADE_SEED = 20260101
export const GRADE_ITERS = 10_000
const LO = 0.05
const HI = 0.95

export interface GradedAttempt {
  arm: string
  task: string
  pass: boolean
  /** 0 for an infra-error, by definition. */
  cost: number
}

export interface Interval {
  point: number
  lo: number
  hi: number
  /** Resamples without a defined value (no pass in the resample). */
  dropped: number
  iters: number
}

export interface TaskSummary {
  task: string
  attempts: number
  passes: number
  passRate: number
  medianPassCost: number
  costPerPass: number
}

export interface ArmSummary {
  arm: string
  attempts: number
  passes: number
  totalCost: number
  passRate: Interval
  medianPassCost: Interval
  costPerPass: Interval
  tasks: TaskSummary[]
}

const spendOf = (xs: readonly GradedAttempt[]) => xs.reduce((s, a) => s + a.cost, 0)
const passesOf = (xs: readonly GradedAttempt[]) => xs.filter((a) => a.pass).length
const cppOf = (xs: readonly GradedAttempt[]) => {
  const p = passesOf(xs)
  return p === 0 ? Infinity : spendOf(xs) / p
}
const medOf = (xs: readonly GradedAttempt[]) => median(xs.filter((a) => a.pass).map((a) => a.cost))

function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN
  const i = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))
  return sorted[i] ?? NaN
}

/** Resamples attempts with replacement inside each task, so a task cannot vanish from a draw. */
function bootstrap(
  attempts: readonly GradedAttempt[],
  stat: (xs: GradedAttempt[]) => number,
  iters: number,
): Interval {
  const strata = new Map<string, GradedAttempt[]>()
  for (const a of attempts) strata.set(a.task, [...(strata.get(a.task) ?? []), a])
  const groups = [...strata.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([, v]) => v)
  const point = stat([...attempts])
  const rng = mulberry32(GRADE_SEED)
  const draws: number[] = []
  let dropped = 0
  for (let i = 0; i < iters; i++) {
    const sample: GradedAttempt[] = []
    for (const g of groups)
      for (let k = 0; k < g.length; k++) {
        const pick = g[Math.floor(rng() * g.length)]
        if (pick !== undefined) sample.push(pick)
      }
    const v = stat(sample)
    if (Number.isFinite(v)) draws.push(v)
    else dropped++
  }
  draws.sort((a, b) => a - b)
  return { point, lo: percentile(draws, LO), hi: percentile(draws, HI), dropped, iters }
}

export function summariseArm(
  arm: string,
  all: readonly GradedAttempt[],
  iters: number = GRADE_ITERS,
): ArmSummary {
  const attempts = all.filter((a) => a.arm === arm)
  const taskIds = [...new Set(attempts.map((a) => a.task))].sort()
  const tasks = taskIds.map((task): TaskSummary => {
    const xs = attempts.filter((a) => a.task === task)
    const passes = passesOf(xs)
    return {
      task,
      attempts: xs.length,
      passes,
      passRate: passes / xs.length,
      medianPassCost: medOf(xs),
      costPerPass: cppOf(xs),
    }
  })
  return {
    arm,
    attempts: attempts.length,
    passes: passesOf(attempts),
    totalCost: spendOf(attempts),
    passRate: bootstrap(attempts, (xs) => passesOf(xs) / xs.length, iters),
    medianPassCost: bootstrap(attempts, medOf, iters),
    costPerPass: bootstrap(attempts, cppOf, iters),
    tasks,
  }
}

export interface Criterion {
  name: string
  value: number
  threshold: number
  pass: boolean
  detail: string
}

export interface Decision {
  criteria: Criterion[]
  /** Tasks where the treatment is cheaper per pass. */
  taskWins: { task: string; treatment: number; baseline: number; win: boolean }[]
  verdict: string
}

export const THRESHOLDS = { saving: 0.15, taskWins: 3, passRateMargin: 0.1 } as const

/** Point-estimate saving; a baseline with no pass is a full saving, a treatment with none a loss. */
function saving(treatment: number, baseline: number): number {
  if (!Number.isFinite(treatment) && !Number.isFinite(baseline)) return NaN
  if (!Number.isFinite(baseline)) return 1
  if (!Number.isFinite(treatment)) return -Infinity
  return 1 - treatment / baseline
}

export function decide(
  treatment: ArmSummary,
  baseline: ArmSummary,
  names: { treatment: string; baseline: string } = {
    treatment: TREATMENT_ARM,
    baseline: BASELINE_ARM,
  },
): Decision {
  const s = saving(treatment.costPerPass.point, baseline.costPerPass.point)
  const taskIds = [...new Set([...treatment.tasks, ...baseline.tasks].map((t) => t.task))].sort()
  const taskWins = taskIds.map((task) => {
    const t = treatment.tasks.find((x) => x.task === task)?.costPerPass ?? Infinity
    const b = baseline.tasks.find((x) => x.task === task)?.costPerPass ?? Infinity
    return { task, treatment: t, baseline: b, win: t < b }
  })
  const wins = taskWins.filter((w) => w.win).length
  const rateDiff = treatment.passRate.point - baseline.passRate.point
  const criteria: Criterion[] = [
    {
      name: 'cost-per-pass saving (point estimate)',
      value: s,
      threshold: THRESHOLDS.saving,
      pass: s >= THRESHOLDS.saving,
      detail: `${names.treatment} cost per pass vs ${names.baseline}: saving >= 15%`,
    },
    {
      name: 'tasks cheaper per pass',
      value: wins,
      threshold: THRESHOLDS.taskWins,
      pass: wins >= THRESHOLDS.taskWins,
      detail: `${names.treatment} cheaper in >= 3 of 4 tasks (no pass loses; a pass beats no pass)`,
    },
    {
      name: 'pass-rate non-inferiority',
      value: rateDiff,
      threshold: -THRESHOLDS.passRateMargin,
      pass: rateDiff >= -THRESHOLDS.passRateMargin - 1e-12,
      detail: `${names.treatment} pass rate >= ${names.baseline} pass rate - 0.10`,
    },
  ]
  const ok = criteria.every((c) => c.pass)
  const failed = criteria.filter((c) => !c.pass).map((c) => c.name)
  return {
    criteria,
    taskWins,
    verdict: ok
      ? 'All three pre-stated criteria met (exploratory, not a gate).'
      : `Not met: ${failed.join('; ')} (exploratory, not a gate).`,
  }
}
