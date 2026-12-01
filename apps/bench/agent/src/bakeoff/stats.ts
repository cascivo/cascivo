/**
 * Statistics for the P0 bake-off gate (docs/proposals/rich-client/PROPOSAL.md §5 "P0 rules").
 *
 * Pre-registered definitions, so the analysis cannot be tuned after the data is seen:
 *
 * - Cost of an attempt is `usage.costUsd`. An infra-error costs 0 by definition: it is our
 *   infrastructure failing, not an arm's spend, and it counts as a failure for pass@1.
 * - Cost, two CO-PRIMARY metrics; the gate needs the 90% CI lower bound of the saving to be at
 *   least 0.15 on BOTH:
 *   1. Task-weighted median: per task, the median `costUsd` over PASSING attempts of each arm;
 *      saving = 1 - geometric mean over tasks of (median_treatment / median_baseline). Weighting
 *      by task stops an arm from winning by passing only the cheap tasks. A task where either arm
 *      has no passing attempt makes the saving -Infinity, which fails the cost test (it is
 *      reported in `tasksWithoutPass`; nothing is excluded after the fact).
 *   2. Cost per pass: total spend of ALL attempts of the arm (failed ones included) divided by
 *      its passes; saving = 1 - cpp_treatment / cpp_baseline.
 * - Intervals are percentile bootstraps: attempts resampled with replacement inside each task
 *   (stratified); the two arms are resampled independently. The point estimate is the observed
 *   statistic.
 * - A resample where the BASELINE has a task (or, for cost per pass, any) without a pass has no
 *   defined saving and is dropped; one where only the TREATMENT lacks a pass is kept as -Infinity.
 *   The dropped share is reported and the gate fails above `maxDroppedShare` (1%).
 * - The gate is two tests, one per livo arm, pooled over the registered models (see analyze.ts):
 *   cost over model x task strata (per-stratum median ratios are scale-free, so models with
 *   different prices pool; cost per pass is a per-model ratio, geometric mean over models);
 *   pass@1 non-inferiority by a model-stratified and a joint task-cluster bootstrap (each drawn
 *   task keeps its observed attempts; infra-errors count as failures), both lower bounds above
 *   -margin at one-sided alpha 0.05 (= 90% two-sided); and per-model sign consistency.
 */
import type { AttemptRecord } from '../eval/results.ts'

export type Rng = () => number

/** Small, fast, seedable; the only source of randomness in this module (never Math.random). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** FNV-1a over the parts, so a per-cell stream does not depend on call order. */
export function hashSeed(...parts: (string | number)[]): number {
  let h = 0x811c9dc5
  for (const ch of parts.join('\u0000')) {
    h ^= ch.codePointAt(0) ?? 0
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

export function normal(rng: Rng): number {
  const u1 = 1 - rng()
  const u2 = rng()
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
}

/** Marsaglia-Tsang. */
function gamma(rng: Rng, shape: number): number {
  if (shape < 1) return gamma(rng, shape + 1) * Math.pow(1 - rng(), 1 / shape)
  const d = shape - 1 / 3
  const c = 1 / Math.sqrt(9 * d)
  for (;;) {
    let x: number
    let v: number
    do {
      x = normal(rng)
      v = 1 + c * x
    } while (v <= 0)
    v = v * v * v
    const u = 1 - rng()
    if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v
  }
}

function beta(rng: Rng, a: number, b: number): number {
  const x = gamma(rng, a)
  const y = gamma(rng, b)
  return x / (x + y)
}

/** Acklam's rational approximation of the standard normal quantile (relative error ~1e-9). */
export function normQuantile(p: number): number {
  if (p <= 0) return -Infinity
  if (p >= 1) return Infinity
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2,
    -3.066479806614716e1, 2.506628277459239,
  ] as const
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
    -1.328068155288572e1,
  ] as const
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ] as const
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416,
  ] as const
  const poly = (k: readonly number[], x: number) => k.reduce((acc, ki) => acc * x + ki, 0)
  const low = 0.02425
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p))
    return poly(c, q) / (poly(d, q) * q + 1)
  }
  if (p > 1 - low) {
    const q = Math.sqrt(-2 * Math.log(1 - p))
    return -poly(c, q) / (poly(d, q) * q + 1)
  }
  const q = p - 0.5
  const r = q * q
  return (poly(a, r) * q) / (poly(b, r) * r + 1)
}

/** Linear-interpolated quantile of an ascending array; +-Infinity propagate instead of becoming NaN. */
function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return NaN
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const a = sorted[lo] ?? NaN
  const b = sorted[Math.min(lo + 1, sorted.length - 1)] ?? NaN
  const frac = pos - lo
  if (frac === 0 || a === b) return a
  if (a === -Infinity) return -Infinity
  if (b === Infinity) return Infinity
  return a + (b - a) * frac
}

export interface Obs {
  pass: boolean
  cost: number
}
/** Observations grouped by task: the bootstrap's strata. Arms compared are aligned by position. */
export type Strata = Obs[][]

type CostRecord = Pick<AttemptRecord, 'task' | 'status' | 'usage'>

const costOf = (r: CostRecord) => (r.status === 'infra-error' ? 0 : (r.usage?.costUsd ?? 0))

/** Strata in task-id order, so the same records always give the same stream. */
export function strataOf(records: readonly CostRecord[]): Strata {
  return alignStrata(records, []).a
}

/** Strata of two record sets over the union of their tasks (a missing task is an empty stratum). */
export function alignStrata(
  a: readonly CostRecord[],
  b: readonly CostRecord[],
  fixedTasks?: readonly string[],
): { tasks: string[]; a: Strata; b: Strata } {
  const group = (rs: readonly CostRecord[]) => {
    const m = new Map<string, Obs[]>()
    for (const r of rs) {
      const list = m.get(r.task) ?? []
      list.push({ pass: r.status === 'pass', cost: costOf(r) })
      m.set(r.task, list)
    }
    return m
  }
  const ga = group(a)
  const gb = group(b)
  const tasks =
    fixedTasks === undefined
      ? [...new Set([...ga.keys(), ...gb.keys()])].sort()
      : [...fixedTasks].sort()
  return {
    tasks,
    a: tasks.map((t) => ga.get(t) ?? []),
    b: tasks.map((t) => gb.get(t) ?? []),
  }
}

function draw(strata: Strata, rng: Rng): Obs[] {
  const out: Obs[] = []
  for (const stratum of strata)
    for (let i = 0; i < stratum.length; i++) {
      const o = stratum[Math.floor(rng() * stratum.length)]
      if (o !== undefined) out.push(o)
    }
  return out
}

export function median(values: number[]): number {
  if (values.length === 0) return NaN
  const s = [...values].sort((x, y) => x - y)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 === 1 ? (s[mid] ?? NaN) : ((s[mid - 1] ?? NaN) + (s[mid] ?? NaN)) / 2
}

const medianPassCost = (obs: readonly Obs[]) => median(obs.filter((o) => o.pass).map((o) => o.cost))

function costPerPassOf(obs: readonly Obs[]): number {
  let spend = 0
  let passes = 0
  for (const o of obs) {
    spend += o.cost
    if (o.pass) passes++
  }
  return passes === 0 ? Infinity : spend / passes
}

const passRateOf = (obs: readonly Obs[]) =>
  obs.length === 0 ? NaN : obs.filter((o) => o.pass).length / obs.length

export interface BootOpts {
  seed?: number
  iters?: number
  level?: number
}
const DEFAULT_ITERS = 10000

/** Percentile interval; NaN draws (undefined statistic) are dropped, +-Infinity are kept. */
function interval(draws: number[], level: number): { lo: number; hi: number } {
  const s = draws.filter((x) => !Number.isNaN(x)).sort((x, y) => x - y)
  const tail = (1 - level) / 2
  return { lo: quantile(s, tail), hi: quantile(s, 1 - tail) }
}

export interface Estimate {
  value: number
  lo: number
  hi: number
}

/**
 * One resample (or, with a null rng, the observed data) of one arm: per stratum, the median
 * passing cost into `med` (NaN when the stratum has no pass) and the spend and passes of all
 * attempts into `spendS` / `passS`.
 */
function drawArm(
  strata: Strata,
  rng: Rng | null,
  buf: Float64Array,
  med: Float64Array,
  spendS: Float64Array,
  passS: Float64Array,
): void {
  for (let i = 0; i < strata.length; i++) {
    const stratum = strata[i] ?? []
    const len = stratum.length
    let k = 0
    let spend = 0
    for (let j = 0; j < len; j++) {
      const o = stratum[rng === null ? j : Math.floor(rng() * len)]
      if (o === undefined) continue
      spend += o.cost
      if (o.pass) buf[k++] = o.cost
    }
    spendS[i] = spend
    passS[i] = k
    if (k === 0) med[i] = NaN
    else {
      const sorted = buf.subarray(0, k).sort()
      const mid = k >> 1
      med[i] =
        k % 2 === 1 ? (sorted[mid] ?? NaN) : ((sorted[mid - 1] ?? NaN) + (sorted[mid] ?? NaN)) / 2
    }
  }
}

/** 1 - geometric mean of the per-stratum median ratios; NaN = undefined (baseline), -Infinity = treatment has no pass. */
function weightedSaving(b: Float64Array, t: Float64Array): number {
  if (b.length === 0) return NaN
  for (const x of b) if (Number.isNaN(x)) return NaN
  for (const x of t) if (Number.isNaN(x)) return -Infinity
  let sum = 0
  for (let i = 0; i < b.length; i++) sum += Math.log((t[i] ?? NaN) / (b[i] ?? NaN))
  return 1 - Math.exp(sum / b.length)
}

/**
 * Pooled cost per pass: within each group (a model) the ratio of the arms' total spend of ALL
 * attempts over passes, then the geometric mean of those ratios over groups. Ratios are
 * scale-free, so models with different prices pool; the model is the unit because a price level
 * belongs to a model, not to a task.
 */
function perPassSaving(
  bS: Float64Array,
  bP: Float64Array,
  tS: Float64Array,
  tP: Float64Array,
  groups: readonly number[],
  G: number,
  acc: Float64Array,
): number {
  acc.fill(0)
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i] ?? 0
    acc[g] = (acc[g] ?? 0) + (bS[i] ?? 0)
    acc[G + g] = (acc[G + g] ?? 0) + (bP[i] ?? 0)
    acc[2 * G + g] = (acc[2 * G + g] ?? 0) + (tS[i] ?? 0)
    acc[3 * G + g] = (acc[3 * G + g] ?? 0) + (tP[i] ?? 0)
  }
  for (let g = 0; g < G; g++) if ((acc[G + g] ?? 0) === 0) return NaN
  for (let g = 0; g < G; g++) if ((acc[3 * G + g] ?? 0) === 0) return -Infinity
  let sum = 0
  for (let g = 0; g < G; g++)
    sum += Math.log(
      (acc[2 * G + g] ?? 0) / (acc[3 * G + g] ?? 1) / ((acc[g] ?? 0) / (acc[G + g] ?? 1)),
    )
  return 1 - Math.exp(sum / G)
}

const maxLen = (s: Strata) => s.reduce((n, x) => Math.max(n, x.length), 0)

export interface CostSummary {
  /** Median costUsd over passing attempts, pooled over tasks (descriptive); NaN with no pass. */
  median: number
  lo: number
  hi: number
  /** Total spend of all attempts / passes. */
  perPass: Estimate
  n: number
  passes: number
}

/** Descriptive pooled cost of one cell; the gate itself uses `savingCI`. */
export function bootstrapMedianCostPerPass(
  records: readonly CostRecord[],
  opts: BootOpts = {},
): CostSummary {
  const strata = strataOf(records)
  const { iters = DEFAULT_ITERS, seed = 1, level = 0.9 } = opts
  const rng = mulberry32(seed)
  const med: number[] = []
  const cpp: number[] = []
  for (let i = 0; i < iters; i++) {
    const s = draw(strata, rng)
    med.push(medianPassCost(s))
    cpp.push(costPerPassOf(s))
  }
  const all = strata.flat()
  const m = interval(med, level)
  const p = interval(cpp, level)
  return {
    median: medianPassCost(all),
    lo: m.lo,
    hi: m.hi,
    perPass: { value: costPerPassOf(all), ...p },
    n: all.length,
    passes: all.filter((o) => o.pass).length,
  }
}

export interface SavingOpts extends BootOpts {
  /** Required saving at the CI lower bound. Default 0.15. */
  threshold?: number
  /** Fail when more resamples than this share are dropped as undefined. Default 0.01. */
  maxDroppedShare?: number
}

export interface SavingResult {
  /** Task-weighted median saving on the observed data; -Infinity when a task lacks a pass. */
  saving: number
  lo: number
  hi: number
  threshold: number
  /** Co-primary 1: the task-weighted median saving's CI lower bound is at least `threshold`. */
  medianMeets: boolean
  /** Co-primary 2: the same on cost per pass. */
  perPass: { saving: number; lo: number; hi: number; meets: boolean }
  /** Tasks where either arm has no passing attempt; any makes the cost test fail. */
  tasksWithoutPass: string[]
  /** Share of resamples dropped as undefined (the larger of the two metrics). */
  droppedShare: number
  /** Gate part A: both co-primaries, no task without a pass, and few enough dropped resamples. */
  meetsThreshold: boolean
}

/**
 * Both co-primary savings of one arm against the baseline over aligned strata (a stratum is a
 * task, or a model x task when pooling models). `groups[i]` is the model of stratum i, for the
 * pooled cost per pass; without it everything is one group.
 */
export function savingCIStrata(
  baseline: Strata,
  treatment: Strata,
  opts: SavingOpts = {},
  taskIds?: readonly string[],
  groups?: readonly number[],
): SavingResult {
  const {
    iters = DEFAULT_ITERS,
    seed = 1,
    level = 0.9,
    threshold = 0.15,
    maxDroppedShare = 0.01,
  } = opts
  const rng = mulberry32(seed)
  const T = baseline.length
  const grp = groups ?? Array.from({ length: T }, () => 0)
  const G = Math.max(0, ...grp) + 1
  const buf = new Float64Array(Math.max(1, maxLen(baseline), maxLen(treatment)))
  const mb = new Float64Array(T)
  const mt = new Float64Array(T)
  const bS = new Float64Array(T)
  const bP = new Float64Array(T)
  const tS = new Float64Array(T)
  const tP = new Float64Array(T)
  const acc = new Float64Array(4 * G)
  const sav: number[] = []
  const cpp: number[] = []
  for (let i = 0; i < iters; i++) {
    drawArm(baseline, rng, buf, mb, bS, bP)
    drawArm(treatment, rng, buf, mt, tS, tP)
    sav.push(weightedSaving(mb, mt))
    cpp.push(perPassSaving(bS, bP, tS, tP, grp, G, acc))
  }
  const s = interval(sav, level)
  const p = interval(cpp, level)
  const droppedShare =
    iters === 0
      ? 0
      : Math.max(sav.filter(Number.isNaN).length, cpp.filter(Number.isNaN).length) / iters

  drawArm(baseline, null, buf, mb, bS, bP)
  drawArm(treatment, null, buf, mt, tS, tP)
  const tasksWithoutPass: string[] = []
  for (let i = 0; i < T; i++)
    if (Number.isNaN(mb[i]) || Number.isNaN(mt[i])) tasksWithoutPass.push(taskIds?.[i] ?? String(i))
  const saving = tasksWithoutPass.length > 0 ? -Infinity : weightedSaving(mb, mt)
  const medianMeets = s.lo >= threshold
  const perPassMeets = p.lo >= threshold
  return {
    saving,
    lo: s.lo,
    hi: s.hi,
    threshold,
    medianMeets,
    perPass: {
      saving: perPassSaving(bS, bP, tS, tP, grp, G, acc),
      lo: p.lo,
      hi: p.hi,
      meets: perPassMeets,
    },
    tasksWithoutPass,
    droppedShare,
    meetsThreshold:
      medianMeets &&
      perPassMeets &&
      tasksWithoutPass.length === 0 &&
      droppedShare <= maxDroppedShare,
  }
}

/** The observed (not resampled) co-primary savings: what the per-model sign check reads. */
export function pointSavings(
  baseline: Strata,
  treatment: Strata,
): { median: number; perPass: number } {
  const T = baseline.length
  const buf = new Float64Array(Math.max(1, maxLen(baseline), maxLen(treatment)))
  const [mb, mt, bS, bP, tS, tP] = Array.from({ length: 6 }, () => new Float64Array(T))
  if (!mb || !mt || !bS || !bP || !tS || !tP) return { median: NaN, perPass: NaN }
  drawArm(baseline, null, buf, mb, bS, bP)
  drawArm(treatment, null, buf, mt, tS, tP)
  const lacking = mb.some(Number.isNaN) || mt.some(Number.isNaN)
  return {
    median: lacking ? -Infinity : weightedSaving(mb, mt),
    perPass: perPassSaving(
      bS,
      bP,
      tS,
      tP,
      Array.from({ length: T }, () => 0),
      1,
      new Float64Array(4),
    ),
  }
}

export function savingCI(
  baseline: readonly CostRecord[],
  treatment: readonly CostRecord[],
  opts: SavingOpts = {},
): SavingResult {
  const a = alignStrata(baseline, treatment)
  return savingCIStrata(a.a, a.b, opts, a.tasks)
}

export interface NonInferiorityInput {
  passesT: number
  nT: number
  passesB: number
  nB: number
  /** Absolute proportion: treatment may be at most this far below baseline. */
  margin: number
  /** One-sided level; 0.05 matches a 90% two-sided interval. */
  alpha?: number
}

function wilson(passes: number, n: number, z: number): { p: number; lo: number; hi: number } {
  const p = passes / n
  const z2 = z * z
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n)
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n)
  return { p, lo: centre - half, hi: centre + half }
}

/** Newcombe-Wilson lower bound of pT - pB; non-inferior iff it is above -margin. */
export function nonInferiority(input: NonInferiorityInput): {
  diff: number
  lower: number
  noninferior: boolean
} {
  const { passesT, nT, passesB, nB, margin, alpha = 0.05 } = input
  if (nT === 0 || nB === 0) return { diff: NaN, lower: NaN, noninferior: false }
  const z = normQuantile(1 - alpha)
  const t = wilson(passesT, nT, z)
  const b = wilson(passesB, nB, z)
  const diff = t.p - b.p
  const lower = diff - Math.sqrt((t.p - t.lo) ** 2 + (b.hi - b.p) ** 2)
  return { diff, lower, noninferior: lower > -margin }
}

type Tally = { n: number; p: number }
const tally = (st: Strata): Tally[] =>
  st.map((x) => ({ n: x.length, p: x.filter((y) => y.pass).length }))

/**
 * Pooled pass@1 non-inferiority over models, by cluster bootstrap; `baseline[m][t]` is model m,
 * task t, and the models have equal cells so each carries equal weight. `joint` draws the same
 * tasks for every model (a task is one cluster across models); `stratified` draws tasks
 * separately within each model (model-stratified). The one-sided `alpha` quantile of pT - pB is
 * the lower bound. Each drawn task keeps its observed attempts. Attempts within a task are
 * correlated, which a plain Newcombe-Wilson interval ignores.
 */
export function pooledNonInferiority(
  baseline: readonly Strata[],
  treatment: readonly Strata[],
  o: {
    margin: number
    mode: 'joint' | 'stratified'
    alpha?: number
    iters?: number
    seed?: number
  },
): { diff: number; lower: number; noninferior: boolean } {
  const { alpha = 0.05, iters = DEFAULT_ITERS, seed = 1 } = o
  const b = baseline.map(tally)
  const t = treatment.map(tally)
  const T = b[0]?.length ?? 0
  if (T === 0) return { diff: NaN, lower: NaN, noninferior: false }
  const total = (x: Tally[][], k: 'n' | 'p') =>
    x.reduce((c, m) => c + m.reduce((d, y) => d + y[k], 0), 0)
  const diff =
    total(t, 'p') / Math.max(1, total(t, 'n')) - total(b, 'p') / Math.max(1, total(b, 'n'))
  const rng = mulberry32(seed)
  const diffs: number[] = []
  const joint = o.mode === 'joint'
  const idx = Array.from({ length: T }, () => 0)
  for (let it = 0; it < iters; it++) {
    let pb = 0
    let nb = 0
    let pt = 0
    let nt = 0
    if (joint) for (let c = 0; c < T; c++) idx[c] = Math.floor(rng() * T)
    for (let m = 0; m < b.length; m++) {
      if (!joint) for (let c = 0; c < T; c++) idx[c] = Math.floor(rng() * T)
      const bm = b[m] ?? []
      const tm = t[m] ?? []
      for (let c = 0; c < T; c++) {
        const i = idx[c] ?? 0
        pb += bm[i]?.p ?? 0
        nb += bm[i]?.n ?? 0
        pt += tm[i]?.p ?? 0
        nt += tm[i]?.n ?? 0
      }
    }
    if (nb > 0 && nt > 0) diffs.push(pt / nt - pb / nb)
  }
  diffs.sort((x, y) => x - y)
  const lower = quantile(diffs, alpha)
  return { diff, lower, noninferior: lower > -o.margin }
}

/** One model's cluster bootstrap; kept for single-model callers and tests. */
export function clusterNonInferiority(
  baseline: Strata,
  treatment: Strata,
  o: { margin: number; alpha?: number; iters?: number; seed?: number },
) {
  return pooledNonInferiority([baseline], [treatment], { ...o, mode: 'joint' })
}

/** Observed pass@1 difference of one model over its tasks. */
export function passDiffOf(baseline: Strata, treatment: Strata): number {
  const r = (st: Strata) => {
    const t = tally(st)
    return (
      t.reduce((c, x) => c + x.p, 0) /
      Math.max(
        1,
        t.reduce((c, x) => c + x.n, 0),
      )
    )
  }
  return r(treatment) - r(baseline)
}

export interface PowerParams {
  passB: number
  passT: number
  /** Attempts per arm over all tasks and models. */
  nPerArm: number
  margin: number
  /** Coefficient of variation of one attempt's cost (lognormal). */
  costCv: number
  /** True saving of the median cost of every treatment arm. */
  trueSaving: number
  seed: number
  sims?: number
  /** Sealed gate tasks (strata). Default 12. */
  tasks?: number
  /** Models, pooled by the gate (and each checked for sign). Default 3. */
  models?: number
  /** Treatment arms (livo, livo-no-generate): one pooled test each, both must pass. Default 2. */
  treatmentArms?: number
  /**
   * Between-task sd of pass rate. Attempts within a task are correlated, so task is a random
   * effect: each task's baseline pass rate is drawn from a Beta with mean `passB` and this sd,
   * shared by every model and arm; a treatment's task rate is the same task shifted on the logit
   * scale to mean ~`passT`.
   */
  taskSd?: number
  /** Arm x task interaction: sd of the treatment's pass-rate deviation on a task, in probability units. */
  armTaskSd?: number
  /** Between-task sd of log cost (tasks differ in size; shared by all arms and models). */
  taskCostSd?: number
  /** Arm x task sd of log cost. */
  armTaskCostSd?: number
  /**
   * Bootstrap iterations of the NI and cost tests per simulation. 0 skips them: only
   * `powerNonInf` (pooled Newcombe-Wilson, a necessary condition) is real, the rest are NaN.
   */
  bootIters?: number
  /** Also run the cost test when the other conditions failed, so `powerCost` is real (slower). */
  reportCost?: boolean
  threshold?: number
  alpha?: number
}

export interface PowerResult {
  /** Every treatment arm passes pooled non-inferiority (stratified and cluster bounds). */
  powerNonInf: number
  /** Every arm passes the pooled cost test; NaN unless `reportCost`. */
  powerCost: number
  /** The real gate: pooled cost, pooled NI and per-model sign consistency, for every arm. */
  powerBoth: number
  /** Monte Carlo standard error of `powerBoth`. */
  seBoth: number
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const logit = (p: number) => Math.log(p / (1 - p))
const expit = (x: number) => 1 / (1 + Math.exp(-x))

function taskPassRate(rng: Rng, mean: number, sd: number): number {
  const m = clamp(mean, 0.02, 0.98)
  const v = Math.min(sd * sd, 0.9 * m * (1 - m))
  if (v <= 0) return m
  const k = (m * (1 - m)) / v - 1
  return clamp(beta(rng, m * k, (1 - m) * k), 0.001, 0.999)
}

/**
 * Power of the REAL gate rule. Per treatment arm (2 tests, intersection-union, no multiplicity
 * correction): the pooled cost test over model x task strata, pooled non-inferiority of pass@1
 * (model-stratified and task-cluster bootstrap), and per-model sign consistency (pass@1 point
 * difference >= -margin and both point savings > 0 for every model). The gate passes only if
 * every arm passes all three.
 */
export function simulatePower(p: PowerParams): PowerResult {
  const {
    sims = 200,
    tasks = 12,
    models = 3,
    treatmentArms = 2,
    taskSd = 0.15,
    armTaskSd = 0.1,
    taskCostSd = 0.3,
    armTaskCostSd = 0.1,
    bootIters = 200,
    reportCost = false,
    threshold = 0.15,
    alpha = 0.05,
  } = p
  const perCell = Math.max(1, Math.ceil(p.nPerArm / (tasks * models)))
  const n = perCell * tasks * models
  const sigma = Math.sqrt(Math.log(1 + p.costCv * p.costCv))
  const shift = logit(clamp(p.passT, 0.02, 0.98)) - logit(clamp(p.passB, 0.02, 0.98))
  const costs = bootIters > 0
  const groups = Array.from({ length: models * tasks }, (_, i) => Math.floor(i / tasks))
  let okNi = 0
  let okCost = 0
  let okBoth = 0
  for (let s = 0; s < sims; s++) {
    const rng = mulberry32(hashSeed(p.seed, s))
    const pb: number[] = []
    const size: number[] = []
    for (let t = 0; t < tasks; t++) {
      pb.push(taskPassRate(rng, p.passB, taskSd))
      size.push(Math.exp(taskCostSd * normal(rng)))
    }
    const mk = (pass: number, factor: number): Obs[] =>
      Array.from({ length: perCell }, () => ({
        pass: rng() < pass,
        cost: costs ? factor * Math.exp(sigma * normal(rng) - (sigma * sigma) / 2) : 0,
      }))
    // Arm x task effects belong to the task, so every model of an arm shares them.
    const armP: number[][] = []
    const armCost: number[][] = []
    for (let a = 0; a < treatmentArms; a++) {
      armP.push(pb.map((q) => expit(logit(q) + shift + (armTaskSd * normal(rng)) / (q * (1 - q)))))
      armCost.push(pb.map(() => Math.exp(armTaskCostSd * normal(rng))))
    }
    const bases: Strata[] = []
    for (let m = 0; m < models; m++) bases.push(pb.map((q, t) => mk(q, size[t] ?? 1)))
    const arms: Strata[][] = []
    for (let a = 0; a < treatmentArms; a++) {
      const perModel: Strata[] = []
      for (let m = 0; m < models; m++)
        perModel.push(
          pb.map((_, t) =>
            mk(armP[a]?.[t] ?? 0, (size[t] ?? 1) * (1 - p.trueSaving) * (armCost[a]?.[t] ?? 1)),
          ),
        )
      arms.push(perModel)
    }
    const passes = (st: Strata[]) =>
      st.reduce((c, m) => c + m.reduce((d, x) => d + x.filter((o) => o.pass).length, 0), 0)
    const baseFlat = bases.flat()

    let ni = arms.every(
      (arm) =>
        nonInferiority({
          passesT: passes(arm),
          nT: n,
          passesB: passes(bases),
          nB: n,
          margin: p.margin,
          alpha,
        }).noninferior,
    )
    if (ni && costs)
      ni = arms.every(
        (arm, a) =>
          pooledNonInferiority(bases, arm, {
            margin: p.margin,
            alpha,
            iters: bootIters,
            seed: hashSeed(p.seed, s, a, 'st'),
            mode: 'stratified',
          }).noninferior &&
          pooledNonInferiority(bases, arm, {
            margin: p.margin,
            alpha,
            iters: bootIters,
            seed: hashSeed(p.seed, s, a, 'jt'),
            mode: 'joint',
          }).noninferior,
      )
    if (ni) okNi++
    if (!costs) continue
    const signs = arms.every((arm) =>
      arm.every((strata, m) => {
        const base = bases[m] ?? []
        if (passDiffOf(base, strata) < -p.margin) return false
        const pt = pointSavings(base, strata)
        return pt.median > 0 && pt.perPass > 0
      }),
    )
    if (!reportCost && !(ni && signs)) continue
    const costOk = arms.every(
      (arm, a) =>
        savingCIStrata(
          baseFlat,
          arm.flat(),
          { iters: bootIters, seed: hashSeed(p.seed, s, a, 'boot'), threshold },
          undefined,
          groups,
        ).meetsThreshold,
    )
    if (costOk) okCost++
    if (ni && signs && costOk) okBoth++
  }
  const both = costs ? okBoth / sims : NaN
  return {
    powerNonInf: okNi / sims,
    powerCost: costs && reportCost ? okCost / sims : NaN,
    powerBoth: both,
    seBoth: costs ? Math.sqrt((both * (1 - both)) / sims) : NaN,
  }
}

export interface AttemptsForPower {
  attemptsPerCell: number
  nPerArm: number
  power: PowerResult
  /** False when even `maxPerCell` attempts do not reach the target. */
  reached: boolean
}

export interface ConfirmOptions {
  sims: number
  bootIters: number
}

/**
 * The smallest attempts per (task, model, arm) cell whose joint power reaches `target`.
 * Phase 1 locates it with the search settings in `params` (Newcombe-Wilson alone first, which is
 * cheap and a lower bound, then the full rule). Phase 2, when `confirm` is given, re-measures
 * the located k with more simulations and bootstrap iterations and steps k up by about 10% until
 * the confirmed power reaches the target. Simulations reuse the same seeds at every size.
 */
export function attemptsForPower(
  target: number,
  params: Omit<PowerParams, 'nPerArm'>,
  maxPerCell = 40,
  confirm?: ConfirmOptions,
): AttemptsForPower {
  const cells = (params.tasks ?? 12) * (params.models ?? 3)
  const cache = new Map<number, PowerResult>()
  const run = (k: number, over: Partial<PowerParams>) =>
    simulatePower({ ...params, ...over, nPerArm: k * cells })
  const at = (k: number): PowerResult => {
    let r = cache.get(k)
    if (r === undefined) {
      r = run(k, {})
      cache.set(k, r)
    }
    return r
  }
  const finish = (k: number, reached: boolean): AttemptsForPower => {
    if (confirm === undefined)
      return { attemptsPerCell: k, nPerArm: k * cells, power: at(k), reached }
    let kk = k
    let power = run(kk, confirm)
    while (power.powerBoth < target && kk < maxPerCell) {
      kk = Math.min(maxPerCell, Math.max(kk + 1, Math.ceil(kk * 1.1)))
      power = run(kk, confirm)
    }
    return {
      attemptsPerCell: kk,
      nPerArm: kk * cells,
      power,
      reached: reached && power.powerBoth >= target,
    }
  }

  let niLo = 0
  let niHi = 1
  while (run(niHi, { bootIters: 0 }).powerNonInf < target) {
    if (niHi >= maxPerCell) return finish(maxPerCell, false)
    niLo = niHi
    niHi = Math.min(niHi * 2, maxPerCell)
  }
  while (niHi - niLo > 1) {
    const mid = Math.floor((niLo + niHi) / 2)
    if (run(mid, { bootIters: 0 }).powerNonInf >= target) niHi = mid
    else niLo = mid
  }

  let lo = niHi - 1
  let hi = niHi
  while (at(hi).powerBoth < target) {
    if (hi >= maxPerCell) return finish(maxPerCell, false)
    lo = hi
    hi = Math.min(Math.ceil(hi * 1.25) + 1, maxPerCell)
  }
  // Stop at 5% of k: finer than that is inside the Monte Carlo noise of the power itself.
  while (hi - lo > Math.max(1, Math.floor(hi * 0.05))) {
    const mid = Math.floor((lo + hi) / 2)
    if (at(mid).powerBoth >= target) hi = mid
    else lo = mid
  }
  return finish(hi, true)
}

export interface PilotEstimate {
  model: string
  arm: string
  n: number
  passRate: number
  /** Mean over tasks (with two or more passes) of the within-task SD / mean of passing cost. */
  costCv: number
  /** SD of the per-task pass rates; 0 below two tasks. */
  taskSd: number
}

const sd = (xs: number[]) => {
  if (xs.length < 2) return 0
  const m = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1))
}

/** Pass rate, within-task cost CV and between-task spread per model and arm: the power inputs. */
export function pilotVariance(
  records: readonly (CostRecord & Pick<AttemptRecord, 'arm' | 'model'>)[],
): PilotEstimate[] {
  const groups = new Map<string, { model: string; arm: string; rs: CostRecord[] }>()
  for (const r of records) {
    const key = JSON.stringify([r.model, r.arm])
    const g = groups.get(key) ?? { model: r.model, arm: r.arm, rs: [] }
    g.rs.push(r)
    groups.set(key, g)
  }
  return [...groups.values()].map(({ model, arm, rs }) => {
    const strata = strataOf(rs)
    const all = strata.flat()
    const cvs = strata.flatMap((st) => {
      const costs = st.filter((o) => o.pass).map((o) => o.cost)
      const mean = costs.reduce((a, b) => a + b, 0) / (costs.length || 1)
      return costs.length >= 2 && mean > 0 ? [sd(costs) / mean] : []
    })
    return {
      model,
      arm,
      n: all.length,
      passRate: passRateOf(all),
      costCv: cvs.length === 0 ? 0 : cvs.reduce((a, b) => a + b, 0) / cvs.length,
      taskSd: sd(strata.map(passRateOf)),
    }
  })
}

export interface LanguageCheck {
  /** Rust / TypeScript cost per pass; above 1.10 fails Rust. */
  costPerPassRatio: Estimate
  /** Rust / TypeScript pass@1; below 0.90 fails Rust. Not finite when TypeScript never passed. */
  passRatio: Estimate
  rustFails: boolean
  /** TypeScript has no passing attempt, so the ratios are undefined and nothing is decided. */
  inconclusive: boolean
  reasons: string[]
  fallbackToTs: boolean
}

/**
 * §7.2 risk check, not a gate. The decision uses the point estimates ("more than 10% worse");
 * the bootstrap 90% CIs are reported beside them so a close call is visible.
 */
export function languageCheck(
  rust: readonly AttemptRecord[],
  ts: readonly AttemptRecord[],
  opts: BootOpts = {},
): LanguageCheck {
  const { iters = DEFAULT_ITERS, seed = 1, level = 0.9 } = opts
  const sr = strataOf(rust)
  const st = strataOf(ts)
  const rng = mulberry32(seed)
  const cost: number[] = []
  const pass: number[] = []
  for (let i = 0; i < iters; i++) {
    const r = draw(sr, rng)
    const t = draw(st, rng)
    cost.push(costPerPassOf(r) / costPerPassOf(t))
    pass.push(passRateOf(r) / passRateOf(t))
  }
  const r = sr.flat()
  const t = st.flat()
  const costRatio = costPerPassOf(r) / costPerPassOf(t)
  const passRatio = passRateOf(r) / passRateOf(t)
  const inconclusive = passRateOf(t) === 0
  const reasons: string[] = []
  if (inconclusive)
    reasons.push('TypeScript has no passing attempt: the ratios are undefined, nothing is decided')
  if (costRatio > 1.1)
    reasons.push(`cost per pass is ${costRatio.toFixed(2)}x TypeScript's (limit 1.10x)`)
  if (passRateOf(r) < 0.9 * passRateOf(t))
    reasons.push(
      `pass@1 is ${passRateOf(r).toFixed(2)} against TypeScript's ${passRateOf(t).toFixed(2)} (limit 90%)`,
    )
  const fails = !inconclusive && reasons.length > 0
  const ci = interval(cost, level)
  const pi = interval(pass, level)
  return {
    costPerPassRatio: { value: costRatio, ...ci },
    passRatio: { value: passRatio, ...pi },
    rustFails: fails,
    inconclusive,
    reasons,
    fallbackToTs: fails,
  }
}
