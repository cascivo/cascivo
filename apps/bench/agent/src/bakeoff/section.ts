/**
 * The `bakeoff` section of evals.json: an optional top-level key, so a document without it is
 * still valid and the site (which reads only `schemaVersion`, `latest` and `history`) ignores it.
 * Non-finite numbers are `null`, since JSON cannot carry NaN.
 */
export interface Ci {
  value: number | null
  lo: number | null
  hi: number | null
}

export interface ArmVerdict {
  /** The treatment arm: `livo` or `livo-no-generate`. */
  arm: string
  baselineN: number
  baselinePasses: number
  treatmentN: number
  treatmentPasses: number
  /** Median cost of passing attempts, with its bootstrap CI. */
  baselineMedianCostUsd: Ci
  treatmentMedianCostUsd: Ci
  /** 1 - median_t / median_b. */
  saving: Ci
  /** Secondary: the same on total spend / passes. */
  savingPerPass: Ci
  /** Tasks where either arm has no passing attempt (any fails part A). */
  tasksWithoutPass: string[]
  /** Share of bootstrap resamples dropped as undefined. */
  droppedShare: number
  /** Part A: both co-primary savings (task-weighted median, cost per pass) have CI lower bound >= threshold. */
  costPass: boolean
  passDiff: number | null
  /** Newcombe-Wilson lower bound of pass@1_t - pass@1_b. */
  passDiffLower: number | null
  /** Lower bound of the task-cluster bootstrap; part B needs both bounds above -margin. */
  passDiffLowerCluster: number | null
  /** Part B. */
  nonInferior: boolean
  pass: boolean
}

export interface ModelVerdict {
  model: string
  arms: ArmVerdict[]
  pass: boolean
}

export interface LanguageBlock {
  rustN: number
  tsN: number
  costPerPassRatio: Ci
  passRatio: Ci
  rustFails: boolean
  reasons: string[]
  /** TypeScript never passed: ratios undefined, nothing decided. */
  inconclusive: boolean
  fallbackToTs: boolean
}

export interface PilotBlock {
  arms: {
    model: string
    arm: string
    n: number
    passRate: number
    costCv: number
    taskSd: number
  }[]
  plannedSaving: number
  targetPower: number
  /** Pass rates the power estimate assumed, from the pilot's baseline and treatment arms. */
  passB: number
  passT: number
  /** Attempts per task, arm and model for the target power; null when no baseline data. */
  requiredAttemptsPerCell: number | null
  requiredPerArm: number | null
  reached: boolean
}

export interface BakeoffSection {
  preregistered: {
    margin: number
    savingThreshold: number
    level: number
    alpha: number
    iters: number
    seed: number
    maxDroppedShare: number
    infraLimit: number
    definition: string
  }
  /** What the gate was registered to cover; a run that differs cannot pass. */
  config: { models: string[]; attemptsPerCell: number; tasks: string[] }
  /** Exploratory analyses (non-registered parameters) never set gatePass. */
  exploratory: boolean
  models: ModelVerdict[]
  /** Every registered model, task and cell is present and valid, and both livo arms pass for every model. */
  gatePass: boolean
  /** Why gatePass is false for a reason other than a failed test; empty otherwise. */
  gateReasons: string[]
  language: LanguageBlock | null
  pilot: PilotBlock | null
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const fail = (path: string, expected: string): never => {
  throw new Error(`bakeoff section: ${path} is not ${expected}`)
}

function obj(v: unknown, path: string): Record<string, unknown> {
  return isRecord(v) ? v : fail(path, 'an object')
}
const num = (o: Record<string, unknown>, k: string, path: string): number => {
  const v = o[k]
  return typeof v === 'number' && Number.isFinite(v) ? v : fail(`${path}.${k}`, 'a finite number')
}
const numOrNull = (o: Record<string, unknown>, k: string, path: string): number | null =>
  o[k] === null ? null : num(o, k, path)
const str = (o: Record<string, unknown>, k: string, path: string): string => {
  const v = o[k]
  return typeof v === 'string' ? v : fail(`${path}.${k}`, 'a string')
}
const bool = (o: Record<string, unknown>, k: string, path: string): boolean => {
  const v = o[k]
  return typeof v === 'boolean' ? v : fail(`${path}.${k}`, 'a boolean')
}
function list<T>(
  o: Record<string, unknown>,
  k: string,
  path: string,
  read: (v: unknown, p: string) => T,
): T[] {
  const v = o[k]
  if (!Array.isArray(v)) return fail(`${path}.${k}`, 'an array')
  return v.map((item: unknown, i) => read(item, `${path}.${k}[${i}]`))
}
function ci(o: Record<string, unknown>, k: string, path: string): Ci {
  const c = obj(o[k], `${path}.${k}`)
  const where = `${path}.${k}`
  return {
    value: numOrNull(c, 'value', where),
    lo: numOrNull(c, 'lo', where),
    hi: numOrNull(c, 'hi', where),
  }
}

function parseArm(raw: unknown, path: string): ArmVerdict {
  const o = obj(raw, path)
  return {
    arm: str(o, 'arm', path),
    baselineN: num(o, 'baselineN', path),
    baselinePasses: num(o, 'baselinePasses', path),
    treatmentN: num(o, 'treatmentN', path),
    treatmentPasses: num(o, 'treatmentPasses', path),
    tasksWithoutPass: list(o, 'tasksWithoutPass', path, (v, p) =>
      typeof v === 'string' ? v : fail(p, 'a string'),
    ),
    droppedShare: num(o, 'droppedShare', path),
    baselineMedianCostUsd: ci(o, 'baselineMedianCostUsd', path),
    treatmentMedianCostUsd: ci(o, 'treatmentMedianCostUsd', path),
    saving: ci(o, 'saving', path),
    savingPerPass: ci(o, 'savingPerPass', path),
    costPass: bool(o, 'costPass', path),
    passDiff: numOrNull(o, 'passDiff', path),
    passDiffLower: numOrNull(o, 'passDiffLower', path),
    passDiffLowerCluster: numOrNull(o, 'passDiffLowerCluster', path),
    nonInferior: bool(o, 'nonInferior', path),
    pass: bool(o, 'pass', path),
  }
}

function parseLanguage(raw: unknown, path: string): LanguageBlock {
  const o = obj(raw, path)
  return {
    rustN: num(o, 'rustN', path),
    tsN: num(o, 'tsN', path),
    costPerPassRatio: ci(o, 'costPerPassRatio', path),
    passRatio: ci(o, 'passRatio', path),
    rustFails: bool(o, 'rustFails', path),
    reasons: list(o, 'reasons', path, (v, p) => (typeof v === 'string' ? v : fail(p, 'a string'))),
    inconclusive: bool(o, 'inconclusive', path),
    fallbackToTs: bool(o, 'fallbackToTs', path),
  }
}

function parsePilot(raw: unknown, path: string): PilotBlock {
  const o = obj(raw, path)
  return {
    arms: list(o, 'arms', path, (v, p) => {
      const a = obj(v, p)
      return {
        model: str(a, 'model', p),
        arm: str(a, 'arm', p),
        n: num(a, 'n', p),
        passRate: num(a, 'passRate', p),
        costCv: num(a, 'costCv', p),
        taskSd: num(a, 'taskSd', p),
      }
    }),
    plannedSaving: num(o, 'plannedSaving', path),
    targetPower: num(o, 'targetPower', path),
    passB: num(o, 'passB', path),
    passT: num(o, 'passT', path),
    requiredAttemptsPerCell: numOrNull(o, 'requiredAttemptsPerCell', path),
    requiredPerArm: numOrNull(o, 'requiredPerArm', path),
    reached: bool(o, 'reached', path),
  }
}

function parseConfig(raw: unknown, path: string): BakeoffSection['config'] {
  const o = obj(raw, path)
  const strs = (k: string) =>
    list(o, k, path, (v, p) => (typeof v === 'string' ? v : fail(p, 'a string')))
  return {
    models: strs('models'),
    attemptsPerCell: num(o, 'attemptsPerCell', path),
    tasks: strs('tasks'),
  }
}

/** Reads the section at the boundary; throws naming the first bad field. */
export function parseBakeoffSection(raw: unknown, path = 'bakeoff'): BakeoffSection {
  const o = obj(raw, path)
  const pre = obj(o.preregistered, `${path}.preregistered`)
  const pp = `${path}.preregistered`
  return {
    preregistered: {
      margin: num(pre, 'margin', pp),
      savingThreshold: num(pre, 'savingThreshold', pp),
      level: num(pre, 'level', pp),
      alpha: num(pre, 'alpha', pp),
      iters: num(pre, 'iters', pp),
      seed: num(pre, 'seed', pp),
      maxDroppedShare: num(pre, 'maxDroppedShare', pp),
      infraLimit: num(pre, 'infraLimit', pp),
      definition: str(pre, 'definition', pp),
    },
    config: parseConfig(o.config, `${path}.config`),
    exploratory: bool(o, 'exploratory', path),
    models: list(o, 'models', path, (v, p) => {
      const m = obj(v, p)
      return {
        model: str(m, 'model', p),
        arms: list(m, 'arms', p, parseArm),
        pass: bool(m, 'pass', p),
      }
    }),
    gatePass: bool(o, 'gatePass', path),
    gateReasons: list(o, 'gateReasons', path, (v, p) =>
      typeof v === 'string' ? v : fail(p, 'a string'),
    ),
    language: o.language === null ? null : parseLanguage(o.language, `${path}.language`),
    pilot: o.pilot === null ? null : parsePilot(o.pilot, `${path}.pilot`),
  }
}
