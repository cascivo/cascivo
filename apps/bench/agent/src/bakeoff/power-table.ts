/**
 * Required attempts per arm for the P0 gate, by simulation (docs/proposals/rich-client/p0/power-table.json).
 *
 * Run: `node src/bakeoff/power-table.ts` from apps/bench/agent (all cores; minutes). Deterministic by seed.
 *
 * Task clustering caveat: attempts within a task are correlated (an easy task passes for every
 * attempt), so n attempts are worth fewer than n independent ones. The simulation therefore draws
 * each task's pass rate from a Beta with the given between-task sd (`taskSd`, a random effect)
 * and, separately, a per-task cost multiplier; the pilot's `taskSd` (pilotVariance) should
 * replace the default here once the P0a baseline has run.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { attemptsForPower, hashSeed, simulatePower } from './stats.ts'

export interface PowerGrid {
  passB: number[]
  margin: number[]
  costCv: number[]
  trueSaving: number[]
  /** Sealed gate tasks. */
  tasks: number[]
  /** Treatment pass rate minus baseline's; default [0]. A small negative one is a true deficit. */
  passTDelta?: number[]
}

export interface PowerAssumptions {
  models: number
  /** livo and livo-no-generate: all must pass for every model. */
  treatmentArms: number
  targetPower: number
  taskSd: number
  armTaskSd: number
  taskCostSd: number
  armTaskCostSd: number
  /** Locating k: cheap. */
  searchSims: number
  searchBootIters: number
  /** Confirming k: the numbers that are reported. */
  confirmSims: number
  confirmBootIters: number
  seed: number
  threshold: number
  alpha: number
  maxPerCell: number
}

export const DEFAULT_GRID: PowerGrid = {
  passB: [0.6, 0.7, 0.8],
  margin: [0.1, 0.15],
  costCv: [0.4, 0.8],
  trueSaving: [0.25, 0.3],
  tasks: [6, 12],
}

/** Two rows with a real 3-point deficit: how much the gate asks for when livo is slightly worse. */
export const DEFICIT_GRID: PowerGrid = {
  passB: [0.7],
  margin: [0.1, 0.15],
  costCv: [0.4],
  trueSaving: [0.3],
  passTDelta: [-0.03],
  tasks: [6, 12],
}

export const DEFAULT_ASSUMPTIONS: PowerAssumptions = {
  models: 3,
  treatmentArms: 2,
  targetPower: 0.8,
  taskSd: 0.15,
  armTaskSd: 0.1,
  taskCostSd: 0.3,
  armTaskCostSd: 0.1,
  searchSims: 200,
  searchBootIters: 100,
  confirmSims: 1000,
  confirmBootIters: 1000,
  seed: 20260101,
  threshold: 0.15,
  alpha: 0.05,
  maxPerCell: 40,
}

export interface PowerPoint {
  passB: number
  passT: number
  margin: number
  costCv: number
  trueSaving: number
  tasks: number
}

export interface PowerRow extends PowerPoint {
  /** Per task, model and arm. */
  attemptsPerCell: number
  /** Pooled over every task and model, per arm. */
  attemptsPerArm: number
  /** False when `maxPerCell` attempts still miss the target: the gate is then not decidable. */
  reached: boolean
  power: {
    nonInferiority: number
    both: number
    /** Monte Carlo standard error of `both`. */ se: number
  }
}

export function gridPoints(grid: PowerGrid): PowerPoint[] {
  const points: PowerPoint[] = []
  for (const passB of grid.passB)
    for (const delta of grid.passTDelta ?? [0])
      for (const margin of grid.margin)
        for (const costCv of grid.costCv)
          for (const trueSaving of grid.trueSaving)
            for (const tasks of grid.tasks)
              points.push({
                passB,
                passT: Math.round((passB + delta) * 1e6) / 1e6,
                margin,
                costCv,
                trueSaving,
                tasks,
              })
  return points
}

export function computeRow(pt: PowerPoint, overrides: Partial<PowerAssumptions> = {}): PowerRow {
  const a = { ...DEFAULT_ASSUMPTIONS, ...overrides }
  const r = attemptsForPower(
    a.targetPower,
    {
      ...pt,
      seed: hashSeed(a.seed, pt.passB, pt.passT, pt.margin, pt.costCv, pt.trueSaving, pt.tasks),
      sims: a.searchSims,
      bootIters: a.searchBootIters,
      models: a.models,
      treatmentArms: a.treatmentArms,
      taskSd: a.taskSd,
      armTaskSd: a.armTaskSd,
      taskCostSd: a.taskCostSd,
      armTaskCostSd: a.armTaskCostSd,
      threshold: a.threshold,
      alpha: a.alpha,
    },
    a.maxPerCell,
    { sims: a.confirmSims, bootIters: a.confirmBootIters },
  )
  return {
    ...pt,
    attemptsPerCell: r.attemptsPerCell,
    attemptsPerArm: r.nPerArm,
    reached: r.reached,
    power: { nonInferiority: r.power.powerNonInf, both: r.power.powerBoth, se: r.power.seBoth },
  }
}

export interface TypeIRow extends PowerPoint {
  attemptsPerCell: number
  /** Share of simulations in which the gate passed although livo is truly worse by exactly the margin. */
  falsePassRate: number
  se: number
}

/** Type I error: livo truly worse by exactly the margin (passT = passB - margin), cost really cheaper. */
export function computeTypeI(
  pt: PowerPoint,
  attemptsPerCell: number,
  overrides: Partial<PowerAssumptions> = {},
): TypeIRow {
  const a = { ...DEFAULT_ASSUMPTIONS, ...overrides }
  const passT = Math.round((pt.passB - pt.margin) * 1e6) / 1e6
  const r = simulatePower({
    ...pt,
    passT,
    nPerArm: attemptsPerCell * pt.tasks * a.models,
    seed: hashSeed(a.seed, 'typeI', pt.passB, pt.margin, pt.tasks, attemptsPerCell),
    sims: a.confirmSims,
    bootIters: a.confirmBootIters,
    models: a.models,
    treatmentArms: a.treatmentArms,
    taskSd: a.taskSd,
    armTaskSd: a.armTaskSd,
    taskCostSd: a.taskCostSd,
    armTaskCostSd: a.armTaskCostSd,
    threshold: a.threshold,
    alpha: a.alpha,
  })
  return { ...pt, passT, attemptsPerCell, falsePassRate: r.powerBoth, se: r.seBoth }
}

export const TYPE_I_JOBS: { pt: PowerPoint; k: number }[] = [0.1, 0.15].flatMap((margin) =>
  [6, 12].flatMap((tasks) =>
    [20, 40].map((k) => ({
      pt: { passB: 0.7, passT: 0.7 - margin, margin, costCv: 0.4, trueSaving: 0.3, tasks },
      k,
    })),
  ),
)

export function powerRows(grid: PowerGrid, overrides: Partial<PowerAssumptions> = {}): PowerRow[] {
  return gridPoints(grid).map((pt) => computeRow(pt, overrides))
}

export function buildPowerTable(
  grids: readonly PowerGrid[] = [DEFAULT_GRID, DEFICIT_GRID],
  overrides: Partial<PowerAssumptions> = {},
  rows: PowerRow[] = grids.flatMap((g) => powerRows(g, overrides)),
  typeI: TypeIRow[] = [],
) {
  return {
    description:
      'Attempts per cell (task x model x arm) for 80% power of the REAL P0 gate rule, by seeded Monte Carlo ' +
      '(src/bakeoff/stats.ts simulatePower): per livo arm a pooled cost test over model x task strata, pooled ' +
      'non-inferiority (model-stratified and joint task bootstrap) and per-model sign consistency; both arms ' +
      'must pass. attemptsPerCell is capped at maxPerCell; reached:false means the cap was not enough. ' +
      'typeI: the share of simulations that pass the gate although livo is truly worse by exactly the margin.',
    assumptions: { ...DEFAULT_ASSUMPTIONS, ...overrides },
    grids,
    rows,
    typeI,
  }
}

const pad = (s: string | number, n: number) => String(s).padStart(n)

export function formatPowerTable(rows: readonly PowerRow[]): string {
  const head = `${pad('tasks', 5)} ${pad('passB', 6)} ${pad('passT', 6)} ${pad('margin', 7)} ${pad('cv', 5)} ${pad('saving', 7)} ${pad('attempts/cell', 14)} ${pad('attempts/arm', 13)} ${pad('power', 6)} ${pad('se', 6)}`
  const body = rows.map(
    (r) =>
      `${pad(r.tasks, 5)} ${pad(r.passB, 6)} ${pad(r.passT, 6)} ${pad(r.margin, 7)} ${pad(r.costCv, 5)} ${pad(r.trueSaving, 7)} ${pad(r.attemptsPerCell + (r.reached ? '' : '+'), 14)} ${pad(r.attemptsPerArm, 13)} ${pad(r.power.both.toFixed(2), 6)} ${pad(r.power.se.toFixed(3), 6)}`,
  )
  return [head, ...body].join('\n')
}

const OUT = resolve(
  import.meta.dirname,
  '../../../../../docs/proposals/rich-client/p0/power-table.json',
)

type Job = { kind: 'row'; pt: PowerPoint } | { kind: 'typeI'; pt: PowerPoint; k: number }

function runJob(job: Job): PowerRow | TypeIRow {
  return job.kind === 'row' ? computeRow(job.pt) : computeTypeI(job.pt, job.k)
}

/** Jobs are independent and seeded by their own parameters, so any worker order gives the same table. */
function computeParallel(jobs: Job[], workers: number): Promise<(PowerRow | TypeIRow)[]> {
  return new Promise((resolveAll, reject) => {
    const out: (PowerRow | TypeIRow)[] = []
    let next = 0
    let done = 0
    for (let w = 0; w < Math.min(workers, jobs.length); w++) {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { powerTableWorker: true },
      })
      const send = () => {
        const job = jobs[next]
        if (job === undefined) void worker.terminate()
        else worker.postMessage({ i: next++, job })
      }
      worker.on('message', (m: { i: number; result: PowerRow | TypeIRow }) => {
        out[m.i] = m.result
        process.stderr.write(`job ${++done}/${jobs.length}\n`)
        if (done === jobs.length) resolveAll(out)
        send()
      })
      worker.on('error', reject)
      send()
    }
  })
}

if (
  !isMainThread &&
  (workerData as { powerTableWorker?: boolean } | null)?.powerTableWorker === true
) {
  parentPort?.on('message', (m: { i: number; job: Job }) => {
    parentPort?.postMessage({ i: m.i, result: runJob(m.job) })
  })
} else if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const grids = [DEFAULT_GRID, DEFICIT_GRID]
  const jobs: Job[] = [
    ...TYPE_I_JOBS.map(({ pt, k }): Job => ({ kind: 'typeI', pt, k })),
    ...grids.flatMap(gridPoints).map((pt): Job => ({ kind: 'row', pt })),
  ]
  const results = await computeParallel(jobs, Math.max(1, cpus().length))
  const rows = results.filter((r): r is PowerRow => 'reached' in r)
  const typeI = results.filter((r): r is TypeIRow => 'falsePassRate' in r)
  const doc = buildPowerTable(grids, {}, rows, typeI)
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, `${JSON.stringify(doc, null, 2)}\n`)
  process.stdout.write(
    `${formatPowerTable(doc.rows)}\n\ntype I (livo worse by exactly the margin):\n`,
  )
  for (const t of typeI)
    process.stdout.write(
      `tasks ${t.tasks} passB ${t.passB} margin ${t.margin} k ${t.attemptsPerCell}: false pass ${t.falsePassRate.toFixed(3)} (se ${t.se.toFixed(3)})\n`,
    )
  process.stdout.write(`wrote ${OUT}\n`)
}
