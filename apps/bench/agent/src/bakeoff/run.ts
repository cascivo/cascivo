/**
 * The bake-off driver: tasks x arms x models x attempts through one provider, into an
 * EvalRun-compatible results object (same records, so `validity` and `aggregate` apply).
 * Sequential on purpose: the budget cap must stop the run, and a deterministic order makes a
 * dry run reproducible byte for byte.
 */
import {
  DETAIL_MAX,
  type AttemptRecord,
  type AttemptStatus,
  type EvalRun,
} from '../eval/results.ts'
import type { AttemptRequest, AttemptResult, ModelProvider } from './provider.ts'

export interface BakeoffTask {
  id: string
  prompt: string
}

export interface BakeoffRun extends EvalRun {
  seed: number
}

export interface RunOptions {
  provider: ModelProvider
  tasks: readonly BakeoffTask[]
  arms: readonly string[]
  models: readonly string[]
  /** Default 10, the spec's floor; the power estimate says how many are really needed. */
  attempts?: number
  /** No default: a live run must name its budget. */
  maxUsd: number
  seed: number
  /** Builds / type-checks / evaluates the workdir. Required unless the provider reports an outcome. */
  score?: (req: AttemptRequest, res: AttemptResult) => Promise<AttemptStatus>
  workdir?: (req: Omit<AttemptRequest, 'prompt' | 'workdir'>) => string
  /** Fixed by the caller so a dry run does not depend on the clock. */
  meta?: Partial<Pick<EvalRun, 'date' | 'cascivoVersion' | 'commit' | 'shadcnVersion'>>
}

const round = (n: number) => Math.round(n * 1e6) / 1e6

export async function runBakeoff(opts: RunOptions): Promise<BakeoffRun> {
  const attempts = opts.attempts ?? 10
  const records: AttemptRecord[] = []
  let spent = 0
  let exhausted = false

  outer: for (const task of opts.tasks)
    for (const arm of opts.arms)
      for (const model of opts.models)
        for (let attempt = 1; attempt <= attempts; attempt++) {
          if (spent >= opts.maxUsd) {
            exhausted = true
            break outer
          }
          const id = { task: task.id, arm, model, attempt }
          const req: AttemptRequest = {
            ...id,
            prompt: task.prompt,
            workdir: opts.workdir?.(id) ?? '.',
          }
          let usage: AttemptRecord['usage'] = null
          let status: AttemptStatus
          let detail: string | null = null
          try {
            const res = await opts.provider.runAttempt(req)
            usage = res.usage
            spent += res.usage.costUsd
            if (opts.score !== undefined) status = await opts.score(req, res)
            else if (res.outcome !== undefined) status = res.outcome
            else throw new ScoreMissing()
            if (status !== 'pass') detail = res.detail ?? status
          } catch (e) {
            if (e instanceof ScoreMissing)
              throw new Error(
                `provider ${opts.provider.id} reports no outcome: pass a score function to runBakeoff`,
              )
            status = 'infra-error'
            detail = e instanceof Error ? e.message : String(e)
          }
          records.push({
            ...id,
            status,
            detail: detail === null ? null : detail.slice(0, DETAIL_MAX),
            usage,
            tscErrors: null,
            axe: null,
            auditErrors: null,
            auditWarnings: null,
          })
        }

  return {
    schemaVersion: 1,
    date: opts.meta?.date ?? '1970-01-01T00:00:00.000Z',
    cascivoVersion: opts.meta?.cascivoVersion ?? '0.0.0',
    commit: opts.meta?.commit ?? 'dry',
    models: [...opts.models],
    arms: [...opts.arms],
    tasks: opts.tasks.map((t) => t.id),
    attempts,
    maxUsd: opts.maxUsd,
    spentUsd: round(spent),
    budgetExhausted: exhausted,
    shadcnVersion: opts.meta?.shadcnVersion ?? 'n/a',
    records,
    seed: opts.seed,
  }
}

class ScoreMissing extends Error {}
