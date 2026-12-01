#!/usr/bin/env node
/**
 * `pnpm --filter bench-agent bakeoff <subcommand>`: the P0 bake-off (docs/proposals/rich-client).
 *
 * `dry`, `power` and `analyze` need no network and no browser; CI tests them. `run` is the live
 * path and costs money, so it has no default budget.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { parseEvalRun, type AttemptStatus } from '../eval/results.ts'
import { analyze } from './analyze.ts'
import { BAKEOFF_ARMS, PRACTICE_TASKS } from './arms.ts'
import { formatPowerTable, powerRows, type PowerGrid } from './power-table.ts'
import {
  FakeProvider,
  providerFor,
  type AttemptRequest,
  type AttemptResult,
  type ModelPrice,
  type ModelProvider,
} from './provider.ts'
import { runBakeoff } from './run.ts'

const USAGE = `Usage: bakeoff <subcommand> [options]

  dry --out <file> [--attempts 10] [--seed 1]
      Fake model, deterministic, no network: the same seed writes the same bytes.
  analyze --in <run.json> --models a,b --tasks x,y --attempts n [--out <file>]
      Print the gate verdict (the evals.json "bakeoff" section). The registered models, sealed
      tasks and attempts per cell are required; the parameters are PREREG_PARAMS and fixed.
      --exploratory [--seed n] [--iters n] [--margin x] lets you vary them; gatePass is then false.
  power [--pass-b 0.6,0.7,0.8] [--margin 0.10,0.15] [--cv 0.4,0.8] [--saving 0.25,0.30]
        [--tasks 6,12] [--models 3] [--task-sd 0.15] [--target 0.8] [--sims 200] [--boot 100] [--seed 1]
      Attempts per cell for the target power of the real gate rule (a quick search; the
      committed table is power-table.ts). Comma lists make a grid.
  run --models a,b --max-usd <n> --prompts-dir <dir> --scorer <module> --out <file>
      [--arms a,b] [--tasks a,b] [--attempts 10] [--seed 1] [--prices <file.json>]
      Live and PAID. --max-usd has no default. <dir>/<task>.md holds each task prompt; <scorer>
      default-exports (req, res) => Promise<status> and builds and evaluates the workdir.`

export type Out = (text: string) => void
type Env = Readonly<Record<string, string | undefined>>
type Flags = Record<string, string | undefined>
type Scorer = (req: AttemptRequest, res: AttemptResult) => Promise<AttemptStatus>

const csv = (v: string | undefined, fallback: readonly string[]): string[] =>
  v === undefined ? [...fallback] : v.split(',').filter((s) => s !== '')

function num(v: string | undefined, fallback: number, flag: string): number {
  if (v === undefined) return fallback
  const n = Number(v)
  if (!Number.isFinite(n)) throw new Error(`${flag} is not a number: ${v}`)
  return n
}

const nums = (v: string | undefined, fallback: number[], flag: string) =>
  v === undefined ? fallback : v.split(',').map((x) => num(x, NaN, flag))

/** Per-arm pass probability and cost for the dry run: a plausible, clearly fake, livo advantage. */
const DRY_ARMS = {
  'react-tanstack': { passProb: 0.85, costMean: 1 },
  'livo-no-generate': { passProb: 0.85, costMean: 0.7 },
  livo: { passProb: 0.88, costMean: 0.55 },
}
const DRY_MODELS = ['fake-a', 'fake-b', 'fake-c']
const DRY_TASKS = [
  'dry-task-1',
  'dry-task-2',
  'dry-task-3',
  'dry-task-4',
  'dry-task-5',
  'dry-task-6',
]

const BOOLEAN_FLAGS = ['exploratory']

const FLAGS = [
  'out',
  'in',
  'attempts',
  'seed',
  'iters',
  'margin',
  'pass-b',
  'cv',
  'saving',
  'tasks',
  'models',
  'task-sd',
  'target',
  'sims',
  'boot',
  'max-usd',
  'arms',
  'prompts-dir',
  'scorer',
  'prices',
]

function parsePrices(file: string): Record<string, ModelPrice> {
  const raw: unknown = JSON.parse(readFileSync(file, 'utf8'))
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new Error(`${file}: prices must be an object of model -> {inputPerMtok, outputPerMtok}`)
  const prices: Record<string, ModelPrice> = {}
  for (const [model, p] of Object.entries(raw)) {
    const rec: unknown = p
    if (
      typeof rec !== 'object' ||
      rec === null ||
      !('inputPerMtok' in rec) ||
      !('outputPerMtok' in rec) ||
      typeof rec.inputPerMtok !== 'number' ||
      typeof rec.outputPerMtok !== 'number'
    )
      throw new Error(`${file}: price for ${model} needs numeric inputPerMtok and outputPerMtok`)
    prices[model] = { inputPerMtok: rec.inputPerMtok, outputPerMtok: rec.outputPerMtok }
  }
  return prices
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}

export async function main(argv: readonly string[], env: Env, out: Out): Promise<number> {
  const [cmd, ...rest] = argv
  if (cmd === undefined || !['dry', 'analyze', 'power', 'run'].includes(cmd)) throw new Error(USAGE)
  const { values: raw } = parseArgs({
    args: rest,
    strict: true,
    options: {
      ...Object.fromEntries(FLAGS.map((k) => [k, { type: 'string' as const }])),
      ...Object.fromEntries(BOOLEAN_FLAGS.map((k) => [k, { type: 'boolean' as const }])),
    },
  })
  const v: Flags = {}
  for (const [k, x] of Object.entries(raw)) if (typeof x === 'string') v[k] = x
  const exploratory = raw.exploratory === true
  const seed = num(v.seed, 1, '--seed')

  if (cmd === 'dry') {
    if (v.out === undefined) throw new Error('dry needs --out <file>')
    const run = await runBakeoff({
      provider: new FakeProvider({ seed, arms: DRY_ARMS }),
      // Not the practice tasks: the analysis refuses those, and a dry run must be analysable.
      tasks: DRY_TASKS.map((id) => ({ id, prompt: `dry run of ${id}` })),
      arms: BAKEOFF_ARMS,
      models: DRY_MODELS,
      attempts: num(v.attempts, 10, '--attempts'),
      maxUsd: 1e9,
      seed,
    })
    writeJson(v.out, run)
    out(`wrote ${v.out}: ${run.records.length} fake attempts, seed ${seed}\n`)
    return 0
  }

  if (cmd === 'analyze') {
    if (v.in === undefined) throw new Error('analyze needs --in <run.json>')
    if (v.models === undefined || v.tasks === undefined || v.attempts === undefined)
      throw new Error('analyze needs the registered --models, --tasks and --attempts (per cell)')
    const tuned = ['seed', 'iters', 'margin'].filter((k) => v[k as keyof typeof v] !== undefined)
    if (tuned.length > 0 && !exploratory)
      throw new Error(`--${tuned.join(', --')} change the registered parameters: add --exploratory`)
    const run = parseEvalRun(JSON.parse(readFileSync(v.in, 'utf8')))
    const section = analyze(
      run,
      {
        models: csv(v.models, []),
        tasks: csv(v.tasks, []),
        attemptsPerCell: num(v.attempts, NaN, '--attempts'),
      },
      exploratory
        ? {
            exploratory: {
              ...(v.seed === undefined ? {} : { seed }),
              ...(v.iters === undefined ? {} : { iters: num(v.iters, NaN, '--iters') }),
              ...(v.margin === undefined ? {} : { margin: num(v.margin, NaN, '--margin') }),
            },
          }
        : {},
    )
    if (v.out !== undefined) writeJson(v.out, section)
    out(`${JSON.stringify(section, null, 2)}\n`)
    return 0
  }

  if (cmd === 'power') {
    const grid: PowerGrid = {
      passB: nums(v['pass-b'], [0.6, 0.7, 0.8], '--pass-b'),
      margin: nums(v.margin, [0.1, 0.15], '--margin'),
      costCv: nums(v.cv, [0.4, 0.8], '--cv'),
      trueSaving: nums(v.saving, [0.25, 0.3], '--saving'),
      tasks: nums(v.tasks, [6, 12], '--tasks'),
    }
    const rows = powerRows(grid, {
      models: num(v.models, 3, '--models'),
      taskSd: num(v['task-sd'], 0.15, '--task-sd'),
      targetPower: num(v.target, 0.8, '--target'),
      searchSims: num(v.sims, 200, '--sims'),
      searchBootIters: num(v.boot, 100, '--boot'),
      // A quick search: skip the heavy confirmation the committed table runs.
      confirmSims: num(v.sims, 200, '--sims'),
      confirmBootIters: num(v.boot, 100, '--boot'),
      seed,
    })
    out(`${formatPowerTable(rows)}\n`)
    return 0
  }

  return live(v, env, seed, out)
}

async function live(v: Flags, env: Env, seed: number, out: Out): Promise<number> {
  if (v['max-usd'] === undefined)
    throw new Error('run is paid: pass --max-usd <n> (there is no default budget)')
  const maxUsd = num(v['max-usd'], NaN, '--max-usd')
  if (!(maxUsd > 0)) throw new Error('--max-usd must be positive')
  const { models: modelFlag, 'prompts-dir': promptsDir, scorer, out: outFile } = v
  if (
    modelFlag === undefined ||
    promptsDir === undefined ||
    scorer === undefined ||
    outFile === undefined
  )
    throw new Error('run needs --models, --prompts-dir, --scorer and --out')
  const models = csv(modelFlag, [])
  const prices = v.prices === undefined ? {} : parsePrices(v.prices)
  // Every provider is built before the first attempt, so a missing key fails before any spend.
  const providers = new Map(models.map((m) => [m, providerFor(m, env, { prices })]))
  const loaded: unknown = await import(pathToFileURL(scorer).href)
  const score: unknown =
    typeof loaded === 'object' && loaded !== null && 'default' in loaded
      ? loaded.default
      : undefined
  if (typeof score !== 'function')
    throw new Error(`${scorer} must default-export a scoring function`)

  const router: ModelProvider = {
    id: 'router',
    family: 'openai-compatible',
    runAttempt: (req) => {
      const p = providers.get(req.model)
      return p === undefined
        ? Promise.reject(new Error(`no provider for ${req.model}`))
        : p.runAttempt(req)
    },
  }
  const run = await runBakeoff({
    provider: router,
    tasks: csv(v.tasks, PRACTICE_TASKS).map((id) => ({
      id,
      prompt: readFileSync(join(promptsDir, `${id}.md`), 'utf8'),
    })),
    arms: csv(v.arms, BAKEOFF_ARMS),
    models,
    attempts: num(v.attempts, 10, '--attempts'),
    maxUsd,
    seed,
    // The module is the operator's own code, named on the command line; its type is its contract.
    score: score as Scorer,
    meta: { date: new Date().toISOString() },
  })
  writeJson(outFile, run)
  out(
    `wrote ${outFile}: ${run.records.length} attempts, $${run.spentUsd}${run.budgetExhausted ? ' (budget exhausted)' : ''}\n`,
  )
  return 0
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2), process.env, (s) => process.stdout.write(s)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`)
      process.exit(1)
    },
  )
}
