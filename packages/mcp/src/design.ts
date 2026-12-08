/**
 * `design_plan` and `design_check`: the CLI's `cascivo design plan|check`, for an agent.
 *
 * Delegated rather than reimplemented, like `lint_email`: one implementation behind both
 * surfaces is the only way they cannot disagree about a plan or a score. It also keeps
 * `@cascivo/design` (and its Playwright peer) out of this server's install. The CLI loads
 * `@cascivo/design` from the project, so `cwd` has to be one that has it.
 */
import { spawnSync } from 'node:child_process'
import { cliPackage } from './run-cli.js'

export interface DesignPlanInput {
  brief: string
  format?: 'cv' | 'view'
  cwd?: string
}

export interface DesignCheckInput {
  target: string
  max?: number
  /** Playwright storageState JSON, relative to `cwd`, for a page behind a login. */
  storageState?: string
  cwd?: string
}

export interface DesignCheckResult {
  /** True when no `error` finding is left. */
  passed: boolean
  report: string
}

type Spawn = (
  command: string,
  args: string[],
  options: { encoding: 'utf8'; cwd?: string },
) => { status: number | null; stdout: string; stderr: string; error?: Error }

/**
 * A positional the CLI's parser cannot mistake for a flag. spawn passes argv without a shell,
 * so quoting is not the risk; a leading `-` changing what the command does is.
 */
function positional(value: string, name: string): string {
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.startsWith('-')) {
    throw new Error(`${name} must be non-empty and must not start with "-"`)
  }
  return trimmed
}

function failure(result: ReturnType<Spawn>, fallback: string): Error {
  return new Error((result.stderr ?? '').trim() || result.error?.message || fallback)
}

/** The plan for a brief, as `.cv` text (or ViewConfig JSON); throws when the CLI fails. */
export function designPlan(
  { brief, format, cwd }: DesignPlanInput,
  spawn: Spawn = spawnSync as unknown as Spawn,
): string {
  const args = ['-y', cliPackage(), 'design', 'plan', positional(brief, 'brief')]
  if (format) args.push('--format', format)
  const result = spawn('npx', args, { encoding: 'utf8', ...(cwd ? { cwd } : {}) })
  const out = (result.stdout ?? '').trim()
  if (result.status !== 0 || out === '')
    throw failure(result, 'cascivo design plan printed nothing.')
  return out
}

/**
 * Audit a rendered page; throw only when the audit itself could not run.
 *
 * The CLI exits 1 for "this page has errors" and for "I could not run" alike, so the score
 * line decides which: a report means the audit ran, whatever its verdict.
 */
export function designCheck(
  { target, max, storageState, cwd }: DesignCheckInput,
  spawn: Spawn = spawnSync as unknown as Spawn,
): DesignCheckResult {
  const args = ['-y', cliPackage(), 'design', 'check', positional(target, 'target')]
  if (max !== undefined) args.push('--max', String(max))
  if (storageState !== undefined)
    args.push('--storage-state', positional(storageState, 'storageState'))
  const result = spawn('npx', args, { encoding: 'utf8', ...(cwd ? { cwd } : {}) })
  const report = (result.stdout ?? '').trim()
  if (!/^score \d+\/100/.test(report)) {
    throw failure(result, 'cascivo design check produced no report.')
  }
  return { passed: result.status === 0, report }
}
