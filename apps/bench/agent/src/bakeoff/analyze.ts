/**
 * The P0 gate (PROPOSAL.md §5), two tests, one per livo arm against the baseline, pooled over the
 * registered models (intersection-union: both must pass, no multiplicity correction). Per arm:
 * (1) both co-primary pooled savings (median over model x task strata, cost per pass) have a 90%
 * CI lower bound of at least 15%; (2) pooled pass@1 is non-inferior by a model-stratified task
 * bootstrap AND a joint task-cluster bootstrap; (3) every registered model is sign-consistent
 * (pass@1 difference >= -margin, both savings > 0). Per-model CIs are reported for information.
 *
 * The parameters are PREREG_PARAMS and cannot be changed by the caller; the registered models,
 * tasks and attempts per cell are required input, and a run that does not match them (a missing
 * or short cell, an unsealed task, a spent budget, too many infra-errors) cannot pass.
 * Definitions live in ./stats.ts.
 */
import type { AttemptRecord, EvalRun } from '../eval/results.ts'
import { BAKEOFF_ARMS, BASELINE_ARM, PRACTICE_TASKS } from './arms.ts'
import { PREREG_PARAMS, type PreregParams } from './prereg.ts'
import type {
  ArmVerdict,
  BakeoffSection,
  Ci,
  LanguageBlock,
  ModelCheck,
  PilotBlock,
} from './section.ts'
import {
  alignStrata,
  attemptsForPower,
  passDiffOf,
  pooledNonInferiority,
  hashSeed,
  languageCheck,
  pilotVariance,
  savingCIStrata,
} from './stats.ts'

/** What the pre-registration fixed before any gate run. */
export interface PreregConfig {
  models: readonly string[]
  /** Attempts in every (task, arm, model) cell. */
  attemptsPerCell: number
  /** The sealed held-out task ids. */
  tasks: readonly string[]
}

export interface AnalyzeOptions {
  /**
   * Run with other parameters. The result is marked `exploratory` and `gatePass` is false
   * whatever the numbers say.
   */
  exploratory?: Partial<PreregParams>
}

const TREATMENTS = ['livo-no-generate', 'livo'] as const
const LANGUAGE = ['lang-rust', 'lang-ts'] as const
const MAX_REASONS = 20

const DEFINITION =
  'per livo arm: (1) pooled cost, co-primary: geometric mean over model x task strata of the per-stratum median ' +
  'passing costUsd ratio, and the geometric mean over models of the (spend of all attempts / passes) ratio; both ' +
  'CI lower bounds >= savingThreshold; a stratum without a pass in either arm fails; resamples with an undefined ' +
  'baseline are dropped (at most maxDroppedShare). (2) pooled pass@1 non-inferiority: the one-sided alpha lower bound ' +
  'of pT - pB from a model-stratified task bootstrap and from a joint task bootstrap must both exceed -margin. ' +
  '(3) every registered model has pass@1 difference >= -margin and both point savings > 0. Infra-errors cost 0 and ' +
  'count as failures. Both arms must pass; no multiplicity correction.'

const fin = (x: number): number | null => (Number.isFinite(x) ? x : null)
const ci = (value: number, lo: number, hi: number): Ci => ({
  value: fin(value),
  lo: fin(lo),
  hi: fin(hi),
})
const passes = (rs: readonly AttemptRecord[]) => rs.filter((r) => r.status === 'pass').length

/** Structural problems that make the run not the registered one. */
function checkRun(run: EvalRun, config: PreregConfig, params: PreregParams): string[] {
  const reasons: string[] = []
  const sealed = new Set(config.tasks)
  const gateArms = new Set<string>(BAKEOFF_ARMS)
  const leaked = new Set(
    run.records
      .filter((r) => (PRACTICE_TASKS as readonly string[]).includes(r.task) && !sealed.has(r.task))
      .map((r) => r.task),
  )
  if (leaked.size > 0)
    throw new Error(
      `practice task(s) ${[...leaked].join(', ')} are in the results: they must not enter the gate analysis`,
    )
  const unsealed = new Set(
    run.records.filter((r) => gateArms.has(r.arm) && !sealed.has(r.task)).map((r) => r.task),
  )
  for (const t of unsealed) reasons.push(`task ${t} is not in the sealed list`)
  if (run.budgetExhausted) reasons.push('the budget cap stopped the run before it finished')
  const registered = new Set(config.models)
  for (const m of config.models)
    if (!run.models.includes(m)) reasons.push(`registered model ${m} is missing from the run`)
  for (const m of run.models) if (!registered.has(m)) reasons.push(`model ${m} is not registered`)
  for (const model of config.models)
    for (const arm of BAKEOFF_ARMS)
      for (const task of config.tasks) {
        const cell = run.records.filter(
          (r) => r.model === model && r.arm === arm && r.task === task,
        )
        const id = `${model} / ${arm} / ${task}`
        if (cell.length !== config.attemptsPerCell)
          reasons.push(`cell ${id} has ${cell.length} of ${config.attemptsPerCell} attempts`)
        const infra = cell.filter((r) => r.status === 'infra-error').length
        if (cell.length > 0 && infra / cell.length > params.infraLimit)
          reasons.push(
            `cell ${id} has ${infra} infra-errors in ${cell.length} attempts (limit ${params.infraLimit * 100}%)`,
          )
      }
  return reasons.length <= MAX_REASONS
    ? reasons
    : [...reasons.slice(0, MAX_REASONS), `... and ${reasons.length - MAX_REASONS} more`]
}

export function analyze(
  run: EvalRun,
  config: PreregConfig,
  opts: AnalyzeOptions = {},
): BakeoffSection {
  const params: PreregParams = { ...PREREG_PARAMS, ...opts.exploratory }
  const exploratory = opts.exploratory !== undefined
  const gateReasons = checkRun(run, config, params)
  if (exploratory) gateReasons.push('exploratory analysis: gatePass is never true')
  const { iters, margin, threshold, level, alpha, seed, maxDroppedShare } = params
  const inScope = (model: string, arm: string) =>
    run.records.filter((r) => r.model === model && r.arm === arm && config.tasks.includes(r.task))

  const taskOrder = [...config.tasks].sort()
  const baseByModel = config.models.map((m) => inScope(m, BASELINE_ARM))
  const arms: ArmVerdict[] = []
  for (const arm of TREATMENTS) {
    const treatByModel = config.models.map((m) => inScope(m, arm))
    if (treatByModel.every((r) => r.length === 0)) continue
    // Per model, aligned over the sealed task list, so strata line up across models.
    const aligned = config.models.map((_, i) =>
      alignStrata(baseByModel[i] ?? [], treatByModel[i] ?? [], taskOrder),
    )
    const baseStrata = aligned.map((x) => x.a)
    const treatStrata = aligned.map((x) => x.b)
    const ids = config.models.flatMap((m) => taskOrder.map((t) => `${m}/${t}`))
    const groups = config.models.flatMap((_, i) => taskOrder.map(() => i))
    const pooled = savingCIStrata(
      baseStrata.flat(),
      treatStrata.flat(),
      { seed: hashSeed(seed, arm, 'pooled'), iters, level, threshold, maxDroppedShare },
      ids,
      groups,
    )
    const stratified = pooledNonInferiority(baseStrata, treatStrata, {
      margin,
      alpha,
      iters,
      seed: hashSeed(seed, arm, 'stratified'),
      mode: 'stratified',
    })
    const cluster = pooledNonInferiority(baseStrata, treatStrata, {
      margin,
      alpha,
      iters,
      seed: hashSeed(seed, arm, 'cluster'),
      mode: 'joint',
    })
    const nonInferior = stratified.noninferior && cluster.noninferior
    const perModel: ModelCheck[] = config.models.map((model, i) => {
      const b = baseStrata[i] ?? []
      const t = treatStrata[i] ?? []
      const own = savingCIStrata(
        b,
        t,
        { seed: hashSeed(seed, arm, model), iters, level, threshold, maxDroppedShare },
        taskOrder,
      )
      const diff = passDiffOf(b, t)
      return {
        model,
        passDiff: fin(diff),
        saving: ci(own.saving, own.lo, own.hi),
        savingPerPass: ci(own.perPass.saving, own.perPass.lo, own.perPass.hi),
        tasksWithoutPass: own.tasksWithoutPass,
        signOk: diff >= -margin && own.saving > 0 && own.perPass.saving > 0,
      }
    })
    const signConsistent = perModel.every((m) => m.signOk)
    const base = baseByModel.flat()
    const treat = treatByModel.flat()
    arms.push({
      arm,
      baselineN: base.length,
      baselinePasses: passes(base),
      treatmentN: treat.length,
      treatmentPasses: passes(treat),
      saving: ci(pooled.saving, pooled.lo, pooled.hi),
      savingPerPass: ci(pooled.perPass.saving, pooled.perPass.lo, pooled.perPass.hi),
      tasksWithoutPass: pooled.tasksWithoutPass,
      droppedShare: pooled.droppedShare,
      costPass: pooled.meetsThreshold,
      passDiff: fin(cluster.diff),
      passDiffLowerStratified: fin(stratified.lower),
      passDiffLowerCluster: fin(cluster.lower),
      nonInferior,
      perModel,
      signConsistent,
      pass: pooled.meetsThreshold && nonInferior && signConsistent,
    })
  }

  return {
    preregistered: {
      margin,
      savingThreshold: threshold,
      level,
      alpha,
      iters,
      seed,
      maxDroppedShare,
      infraLimit: params.infraLimit,
      definition: DEFINITION,
    },
    config: {
      models: [...config.models],
      attemptsPerCell: config.attemptsPerCell,
      tasks: [...config.tasks],
    },
    exploratory,
    arms,
    gatePass:
      !exploratory &&
      gateReasons.length === 0 &&
      arms.length === TREATMENTS.length &&
      arms.every((a) => a.pass),
    gateReasons,
    language: languageBlock(run, { seed, iters, level }),
    pilot: pilotBlock(run, config, params),
  }
}

function languageBlock(
  run: EvalRun,
  boot: { seed: number; iters: number; level: number },
): LanguageBlock | null {
  const rust = run.records.filter((r) => r.arm === LANGUAGE[0])
  const ts = run.records.filter((r) => r.arm === LANGUAGE[1])
  if (rust.length === 0 || ts.length === 0) return null
  const l = languageCheck(rust, ts, { ...boot, seed: hashSeed(boot.seed, 'language') })
  return {
    rustN: rust.length,
    tsN: ts.length,
    costPerPassRatio: ci(l.costPerPassRatio.value, l.costPerPassRatio.lo, l.costPerPassRatio.hi),
    passRatio: ci(l.passRatio.value, l.passRatio.lo, l.passRatio.hi),
    rustFails: l.rustFails,
    reasons: l.reasons,
    inconclusive: l.inconclusive,
    fallbackToTs: l.fallbackToTs,
  }
}

const mean = (xs: number[]) => (xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length)

/** Attempts needed for 80% power on the real gate rule, with the pilot's own variances. */
function pilotBlock(run: EvalRun, config: PreregConfig, params: PreregParams): PilotBlock | null {
  const plannedSaving = 0.25
  const targetPower = 0.8
  const estimates = pilotVariance(
    run.records.filter((r) => (BAKEOFF_ARMS as readonly string[]).includes(r.arm)),
  )
  const base = estimates.filter((e) => e.arm === BASELINE_ARM)
  if (base.length === 0) return null
  const treat = estimates.filter((e) => e.arm !== BASELINE_ARM)
  const passB = mean(base.map((e) => e.passRate))
  const passT = treat.length === 0 ? passB : mean(treat.map((e) => e.passRate))
  const power = attemptsForPower(
    targetPower,
    {
      passB,
      passT,
      margin: params.margin,
      costCv: mean(base.map((e) => e.costCv)),
      trueSaving: plannedSaving,
      seed: hashSeed(params.seed, 'power'),
      sims: 60,
      bootIters: 60,
      tasks: config.tasks.length,
      models: config.models.length,
      taskSd: mean(base.map((e) => e.taskSd)),
      threshold: params.threshold,
      alpha: params.alpha,
    },
    40,
  )
  return {
    arms: estimates,
    plannedSaving,
    targetPower,
    passB,
    passT,
    requiredAttemptsPerCell: power.attemptsPerCell,
    requiredPerArm: power.nPerArm,
    reached: power.reached,
  }
}
