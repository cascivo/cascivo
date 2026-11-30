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
import { attemptsForPower, hashSeed } from './stats.ts'

export interface PowerGrid {
  passB: number[]
  margin: number[]
  costCv: number[]
  trueSaving: number[]
  /** Treatment pass rate minus baseline's; default [0]. A small negative one is a true deficit. */
  passTDelta?: number[]
}

export interface PowerAssumptions {
  /** Held-out gate tasks. */
  tasks: number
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
}

/** Two rows with a real 3-point deficit: how much the gate asks for when livo is slightly worse. */
export const DEFICIT_GRID: PowerGrid = {
  passB: [0.7],
  margin: [0.1, 0.15],
  costCv: [0.4],
  trueSaving: [0.3],
  passTDelta: [-0.03],
}

export const DEFAULT_ASSUMPTIONS: PowerAssumptions = {
  tasks: 6,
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
  maxPerCell: 60,
}

export interface PowerPoint {
  passB: number
  passT: number
  margin: number
  costCv: number
  trueSaving: number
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
            points.push({
              passB,
              passT: Math.round((passB + delta) * 1e6) / 1e6,
              margin,
              costCv,
              trueSaving,
            })
  return points
}

export function computeRow(pt: PowerPoint, overrides: Partial<PowerAssumptions> = {}): PowerRow {
  const a = { ...DEFAULT_ASSUMPTIONS, ...overrides }
  const r = attemptsForPower(
    a.targetPower,
    {
      ...pt,
      seed: hashSeed(a.seed, pt.passB, pt.passT, pt.margin, pt.costCv, pt.trueSaving),
      sims: a.searchSims,
      bootIters: a.searchBootIters,
      tasks: a.tasks,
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

export function powerRows(grid: PowerGrid, overrides: Partial<PowerAssumptions> = {}): PowerRow[] {
  return gridPoints(grid).map((pt) => computeRow(pt, overrides))
}

export function buildPowerTable(
  grids: readonly PowerGrid[] = [DEFAULT_GRID, DEFICIT_GRID],
  overrides: Partial<PowerAssumptions> = {},
  rows: PowerRow[] = grids.flatMap((g) => powerRows(g, overrides)),
) {
  return {
    description:
      'Attempts per cell (task x model x arm) for 80% power of the REAL P0 gate rule, by seeded Monte Carlo ' +
      "(src/bakeoff/stats.ts simulatePower): every model, both livo arms against that model's baseline, " +
      'non-inferiority by Newcombe-Wilson and task-cluster bootstrap, and both co-primary cost savings. ' +
      'attemptsPerCell is capped at maxPerCell; reached:false means the cap was not enough.',
    assumptions: { ...DEFAULT_ASSUMPTIONS, ...overrides },
    grids,
    rows,
  }
}

const pad = (s: string | number, n: number) => String(s).padStart(n)

export function formatPowerTable(rows: readonly PowerRow[]): string {
  const head = `${pad('passB', 6)} ${pad('passT', 6)} ${pad('margin', 7)} ${pad('cv', 5)} ${pad('saving', 7)} ${pad('attempts/cell', 14)} ${pad('attempts/arm', 13)} ${pad('power', 6)} ${pad('se', 6)}`
  const body = rows.map(
    (r) =>
      `${pad(r.passB, 6)} ${pad(r.passT, 6)} ${pad(r.margin, 7)} ${pad(r.costCv, 5)} ${pad(r.trueSaving, 7)} ${pad(r.attemptsPerCell + (r.reached ? '' : '+'), 14)} ${pad(r.attemptsPerArm, 13)} ${pad(r.power.both.toFixed(2), 6)} ${pad(r.power.se.toFixed(3), 6)}`,
  )
  return [head, ...body].join('\n')
}

const OUT = resolve(
  import.meta.dirname,
  '../../../../../docs/proposals/rich-client/p0/power-table.json',
)

/** Rows are independent and seeded by their own parameters, so any worker order gives the same table. */
function computeParallel(points: PowerPoint[], workers: number): Promise<PowerRow[]> {
  return new Promise((resolveRows, reject) => {
    const rows: PowerRow[] = []
    let next = 0
    let done = 0
    for (let w = 0; w < Math.min(workers, points.length); w++) {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { powerTableWorker: true },
      })
      const send = () => {
        const point = points[next]
        if (point === undefined) void worker.terminate()
        else worker.postMessage({ i: next++, point })
      }
      worker.on('message', (m: { i: number; row: PowerRow }) => {
        rows[m.i] = m.row
        process.stderr.write(`row ${++done}/${points.length}\n`)
        if (done === points.length) resolveRows(rows)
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
  parentPort?.on('message', (m: { i: number; point: PowerPoint }) => {
    parentPort?.postMessage({ i: m.i, row: computeRow(m.point) })
  })
} else if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const grids = [DEFAULT_GRID, DEFICIT_GRID]
  const rows = await computeParallel(grids.flatMap(gridPoints), Math.max(1, cpus().length))
  const doc = buildPowerTable(grids, {}, rows)
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, `${JSON.stringify(doc, null, 2)}\n`)
  process.stdout.write(`${formatPowerTable(doc.rows)}\nwrote ${OUT}\n`)
}
