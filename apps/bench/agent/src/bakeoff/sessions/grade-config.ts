/**
 * Shared constants for grading the session-run kit. Kept separate from kit.ts so the grader
 * has no dependency on how sessions were launched, only on the branch naming scheme.
 */
export const GRADE_ARMS = ['livo', 'react-tanstack'] as const
export type GradeArm = (typeof GRADE_ARMS)[number]

export const GRADE_TASKS = [
  'master-detail',
  'optimistic-edit',
  'multi-step-form',
  'backend-notes-api',
] as const
export type GradeTask = (typeof GRADE_TASKS)[number]

/** The arm the pre-stated thresholds compare against. */
export const TREATMENT_ARM: GradeArm = 'livo'
export const BASELINE_ARM: GradeArm = 'react-tanstack'

/** The branch the grader must be on: its tasks-practice/ and tasks/ are the only trusted EVALs. */
export const BASE_BRANCH = 'claude/livo-p0a'

/** Where each builder session commits its app, relative to the repo root. */
export function starterDir(arm: GradeArm, task: GradeTask): string {
  if (task === 'backend-notes-api') return 'apps/bench/agent/baselines/lang/ts'
  return arm === 'livo'
    ? 'apps/bench/agent/baselines/livo/starter'
    : 'apps/bench/agent/baselines/react-tanstack'
}

/** A builder branch may not touch these; the hidden acceptance tests live there. */
export const PROTECTED_PREFIXES = ['apps/bench/agent/tasks-practice/', 'apps/bench/agent/tasks/']

export interface ParsedBranch {
  arm: GradeArm
  task: GradeTask
  n: number
}

const isArm = (s: string): s is GradeArm => (GRADE_ARMS as readonly string[]).includes(s)
const isTask = (s: string): s is GradeTask => (GRADE_TASKS as readonly string[]).includes(s)

/** `bakeoff/r1/<arm>/<task>/<n>` with n in 1..3; anything else throws, never guesses. */
export function parseBranch(name: string): ParsedBranch {
  const m = /^bakeoff\/r1\/([^/]+)\/([^/]+)\/(\d+)$/.exec(name)
  if (m === null) throw new Error(`bad branch "${name}": expected bakeoff/r1/<arm>/<task>/<n>`)
  const [, arm = '', task = '', num = ''] = m
  const n = Number(num)
  if (!isArm(arm)) throw new Error(`bad branch "${name}": unknown arm "${arm}"`)
  if (!isTask(task)) throw new Error(`bad branch "${name}": unknown task "${task}"`)
  if (!Number.isInteger(n) || n < 1 || n > 3 || String(n) !== num)
    throw new Error(`bad branch "${name}": attempt must be 1..3`)
  return { arm, task, n }
}
