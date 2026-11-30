/**
 * The publish phase: a scored results file in, three committed files out.
 *
 * The results file comes from a CI artifact written by a job that also built and ran what the
 * agents wrote, so it is data this process did not produce: it is parsed once, and the two
 * strings that name the output file are checked before any path is built.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { PUBLISHED_ARMS } from '../arms.ts'
import { parseBakeoffSection, type BakeoffSection } from '../bakeoff/section.ts'
import { MODELS } from '../models.ts'
import { evalDoc, type EvalDocRun } from '../report.ts'
import { aggregate, INFRA_THRESHOLD, validity, type AggregateRow } from './aggregate.ts'
import { parseEvalRun, parseRunMeta, type EvalRun, type RunMeta } from './results.ts'
import { TASK_IDS } from './tasks.ts'

export interface EvalsLatest {
  /** YYYY-MM-DD of the newest run that makes up `latest`. */
  date: string
  cascivoVersion: string
  /** Each model's own run: a model carried over from an older run keeps that run's version. */
  models: { model: string; date: string; cascivoVersion: string; attempts: number }[]
  rows: AggregateRow[]
  /** The full `spentUsd` of every run that contributes a model, even if it also holds a superseded one. */
  costUsd: number
}

export interface EvalsJson {
  schemaVersion: 1
  /** Null only when evals.json is rebuilt from a results directory with no valid run. */
  latest: EvalsLatest | null
  /** One entry per published run: the shards of one run (same day, version and commit) merge. */
  history: {
    date: string
    cascivoVersion: string
    passAt1: Record<string, Record<string, number>>
  }[]
  /**
   * The P0 bake-off analysis (src/bakeoff). Optional and absent from every published file
   * until a bake-off is run, so schemaVersion stays 1 and older readers ignore it.
   */
  bakeoff?: BakeoffSection
}

export const RESULTS_DIR = 'apps/bench/agent/results'
const EVALS_JSON = 'apps/site/public/evals.json'
const DOC = 'docs/AGENT-BENCHMARKS.md'

// These two strings become a file name, so only the shapes a real run produces get through.
const ISO_DATE = /^(\d{4}-\d{2}-\d{2})(?:T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

export interface EvalEntry {
  /** File name inside the results directory. */
  file: string
  run: EvalRun
  /** YYYY-MM-DD. */
  day: string
}

/** The results file name for a run; throws when its date or version could not be a real run's. */
export function resultsFileName(run: Pick<EvalRun, 'date' | 'cascivoVersion'>): string {
  const day = ISO_DATE.exec(run.date)?.[1]
  if (day === undefined || Number.isNaN(Date.parse(run.date)))
    throw new Error(`eval results: date ${JSON.stringify(run.date)} is not an ISO 8601 date`)
  if (!SEMVER.test(run.cascivoVersion))
    throw new Error(
      `eval results: cascivoVersion ${JSON.stringify(run.cascivoVersion)} is not a semantic version`,
    )
  return `${day}-${run.cascivoVersion}.json`
}

/** Same guard as `assertInside` in packages/cli, which bench-agent does not depend on. */
function assertInside(root: string, target: string): string {
  const base = resolve(root)
  const full = resolve(target)
  if (full !== base && !full.startsWith(base + sep))
    throw new Error(`Refusing to write outside ${base}: ${full}`)
  return full
}

function whyNotValid(run: EvalRun): string {
  if (run.budgetExhausted) return 'the budget cap stopped new sessions'
  const expected = run.tasks.length * run.arms.length * run.models.length * run.attempts
  if (validity(run) === 'invalid') {
    const infra = run.records.filter((r) => r.status === 'infra-error').length
    return `${infra} of ${run.records.length} attempts were infra-errors, over the ${INFRA_THRESHOLD * 100}% limit`
  }
  return `${run.records.length} records for ${expected} expected attempts, or records outside tasks × arms × models × attempts`
}

const when = (e: EvalEntry) => Date.parse(e.run.date)
const oldestFirst = (a: EvalEntry, b: EvalEntry) =>
  when(a) - when(b) || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)

const modelRank = (model: string) => {
  const i = (MODELS as readonly string[]).indexOf(model)
  return i === -1 ? MODELS.length : i
}

/** Per model, its newest run; the budget fallback publishes Sonnet and Haiku as separate runs. */
function newestPerModel(entries: EvalEntry[]): { model: string; entry: EvalEntry }[] {
  const newest = new Map<string, EvalEntry>()
  for (const entry of [...entries].sort(oldestFirst))
    for (const model of entry.run.models) newest.set(model, entry)
  return [...newest]
    .map(([model, entry]) => ({ model, entry }))
    .sort((a, b) => modelRank(a.model) - modelRank(b.model) || (a.model < b.model ? -1 : 1))
}

const round = (n: number) => Math.round(n * 1e6) / 1e6

/**
 * What `latest` and the Markdown both describe, built once so they cannot differ: each model's
 * rows come from its newest run only. `run` carries the newest run's metadata over the merged
 * records, for the tables that need them. Null when there is no valid run.
 */
function latestRun(entries: EvalEntry[]): {
  run: EvalRun
  files: string[]
  day: string
  rows: AggregateRow[]
  sources: EvalDocRun[]
} | null {
  const picked = newestPerModel(entries)
  const newest = picked
    .map((p) => p.entry)
    .sort(oldestFirst)
    .at(-1)
  if (newest === undefined) return null
  const distinct = [...new Set(picked.map((p) => p.entry))].sort(oldestFirst)
  const union = (pick: (r: EvalRun) => string[]) => [
    ...new Set(picked.flatMap((p) => pick(p.entry.run))),
  ]
  return {
    run: {
      ...newest.run,
      models: picked.map((p) => p.model),
      arms: union((r) => r.arms),
      tasks: union((r) => r.tasks),
      attempts: Math.max(...picked.map((p) => p.entry.run.attempts)),
      spentUsd: round(distinct.reduce((sum, e) => sum + e.run.spentUsd, 0)),
      records: picked.flatMap((p) => p.entry.run.records.filter((r) => r.model === p.model)),
    },
    day: newest.day,
    files: distinct.map((e) => `${RESULTS_DIR}/${e.file}`),
    rows: picked.flatMap((p) => aggregate(p.entry.run).filter((r) => r.model === p.model)),
    sources: distinct.map((e) => ({
      file: `${RESULTS_DIR}/${e.file}`,
      run: e.run,
      models: picked.filter((p) => p.entry === e).map((p) => p.model),
    })),
  }
}

/** Mean pass@1 per model and arm over a run's tasks. */
function passAt1(run: EvalRun): Record<string, Record<string, number>> {
  const rows = aggregate(run)
  // Ids come from the file: `fromEntries` defines own properties, so `__proto__` stays a key.
  return Object.fromEntries(
    run.models.map((model) => [
      model,
      Object.fromEntries(
        run.arms.flatMap((arm) => {
          const cells = rows.filter((r) => r.model === model && r.arm === arm && r.attempts > 0)
          return cells.length === 0
            ? []
            : [[arm, round(cells.reduce((sum, r) => sum + r.passAt1, 0) / cells.length)]]
        }),
      ),
    ]),
  )
}

/** `evals.json` for a set of valid runs. */
export function buildEvalsJson(entries: EvalEntry[], bakeoff?: BakeoffSection): EvalsJson {
  const latest = latestRun(entries)
  const picked = newestPerModel(entries)
  return {
    schemaVersion: 1,
    latest:
      latest === null
        ? null
        : {
            date: latest.day,
            cascivoVersion: latest.run.cascivoVersion,
            models: picked.map((p) => ({
              model: p.model,
              date: p.entry.day,
              cascivoVersion: p.entry.run.cascivoVersion,
              attempts: p.entry.run.attempts,
            })),
            rows: latest.rows,
            costUsd: latest.run.spentUsd,
          },
    history: history(entries),
    ...(bakeoff === undefined ? {} : { bakeoff }),
  }
}

/**
 * Boundary check for an evals.json read back from disk: the shape this module writes, with the
 * optional `bakeoff` section validated when present. Unknown keys are tolerated, as the site does.
 */
export function validateEvalsJson(raw: unknown): EvalsJson {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new Error('evals.json: the document is not an object')
  const doc = raw as Record<string, unknown>
  if (doc.schemaVersion !== 1) throw new Error('evals.json: schemaVersion is not 1')
  if (!Array.isArray(doc.history)) throw new Error('evals.json: history is not an array')
  if (doc.latest !== null && (typeof doc.latest !== 'object' || Array.isArray(doc.latest)))
    throw new Error('evals.json: latest is not an object or null')
  const { bakeoff, ...rest } = doc
  return {
    ...(rest as unknown as Omit<EvalsJson, 'bakeoff'>),
    ...(bakeoff === undefined ? {} : { bakeoff: parseBakeoffSection(bakeoff) }),
  }
}

/**
 * Oldest first, one entry per run: the workflow publishes each model's shard as its own results
 * file, and the shards of one run share its day, cascivo version and commit. A later shard's
 * model replaces an earlier one's (a re-run of that shard).
 */
function history(entries: EvalEntry[]): EvalsJson['history'] {
  const runs = new Map<
    string,
    { date: string; cascivoVersion: string; passAt1: Map<string, Record<string, number>> }
  >()
  for (const e of [...entries].sort(oldestFirst)) {
    const key = JSON.stringify([e.day, e.run.cascivoVersion, e.run.commit])
    let run = runs.get(key)
    if (run === undefined) {
      run = { date: e.day, cascivoVersion: e.run.cascivoVersion, passAt1: new Map() }
      runs.set(key, run)
    }
    // A Map, then fromEntries: model ids come from the file, and `__proto__` must stay a key.
    for (const [model, arms] of Object.entries(passAt1(e.run))) run.passAt1.set(model, arms)
  }
  return [...runs.values()].map((r) => ({
    date: r.date,
    cascivoVersion: r.cascivoVersion,
    passAt1: Object.fromEntries(r.passAt1),
  }))
}

/** Valid runs already committed. Anything else in the directory (legacy bench output) is skipped. */
function committedRuns(dir: string): EvalEntry[] {
  let names: string[]
  try {
    names = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith('.json'))
      .map((d) => d.name)
      .sort()
  } catch {
    return []
  }
  const entries: EvalEntry[] = []
  for (const file of names) {
    try {
      const run = parseEvalRun(JSON.parse(readFileSync(join(dir, file), 'utf8')))
      if (validity(run) !== 'valid') continue
      const name = resultsFileName(run)
      entries.push({ file, run, day: name.slice(0, 10) })
    } catch {
      // Not a results file of this schema: legacy bench output, or a file edited by hand.
    }
  }
  return entries
}

/** The same run, whatever file it sits in: when it started, what it ran on and which models. */
const identity = (run: EvalRun) =>
  JSON.stringify([run.date, run.commit, run.cascivoVersion, run.models])

function withoutDuplicates(entries: EvalEntry[]): EvalEntry[] {
  const seen = new Set<string>()
  return entries.filter((e) => {
    const id = identity(e.run)
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

/**
 * `<date>-<version>.json`, or `-2`, `-3`, … when that name holds a different run: the budget
 * fallback publishes Sonnet and Haiku as two runs of the same day. The first name that is free
 * or already holds this very run wins, so republishing is idempotent and nothing else is clobbered.
 */
function freeName(dir: string, run: EvalRun): string {
  const base = resultsFileName(run)
  for (let n = 1; n < 1000; n += 1) {
    const name = n === 1 ? base : `${base.slice(0, -'.json'.length)}-${n}.json`
    const path = assertInside(dir, join(dir, name))
    if (!existsSync(path)) return name
    try {
      if (identity(parseEvalRun(JSON.parse(readFileSync(path, 'utf8')))) === identity(run))
        return name
    } catch {
      // Not a results file: leave it where it is and try the next name.
    }
  }
  throw new Error(`eval results: no free file name for ${base}`)
}

export interface PublishOptions {
  /** Refuse the run unless its models are exactly this one (a workflow shard). */
  expectModel?: string
  /**
   * Also publish a run that is not every published task and arm (a pilot, a `--tasks` subset).
   * For local use: such a run would replace the headline with the mean over its own tasks.
   */
  partial?: boolean
  /**
   * The `run.json` the generate job wrote for this shard. The score job runs agent-written code,
   * which can rewrite the results file; the run metadata must still match what the keyed job,
   * where no agent code runs, recorded. Only read: nothing in it is executed.
   */
  runFile?: string
  /** The current time, for the future-date check. */
  now?: Date
}

/** How far a run's date may be ahead of this machine's clock. */
export const CLOCK_SKEW_MS = 5 * 60_000

/**
 * Every field of generate's run.json: the results file is `{ ...run.json, records }`, so a
 * legitimate run matches it field for field, and a forged `cascivoVersion` (which names the
 * results file and is printed on /evals), `shadcnVersion` or `maxUsd` is as wrong as a forged
 * spend.
 */
export const CROSS_CHECKED = [
  'schemaVersion',
  'date',
  'cascivoVersion',
  'commit',
  'models',
  'arms',
  'tasks',
  'attempts',
  'maxUsd',
  'spentUsd',
  'budgetExhausted',
  'shadcnVersion',
] as const satisfies readonly (keyof RunMeta)[]

function checkAgainstRun(run: EvalRun, runFile: string): void {
  const recorded = parseRunMeta(JSON.parse(readFileSync(runFile, 'utf8')))
  const differs = CROSS_CHECKED.filter(
    (key) => JSON.stringify(run[key]) !== JSON.stringify(recorded[key]),
  )
  if (differs.length > 0)
    throw new Error(
      `eval results do not match the run.json generate wrote (${runFile}): ${differs.join(', ')} differ`,
    )
}

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id))

/**
 * Writes the results file, `evals.json` and `AGENT-BENCHMARKS.md` for a valid run. Throws before
 * writing anything when the run is not that shard's (`expectModel`, `runFile`), covers fewer than
 * every published task and arm (unless `partial`), is dated in the future, is incomplete or
 * invalid, or names an unsafe file. The three writes are not atomic; a crash between them is
 * recovered by running publish again.
 *
 * What it cannot catch: statuses forged by agent code in the score job. The human review of the
 * results PR is the integrity gate (spec §9).
 *
 * @param resultsFile The scored `results.json`.
 * @param repo The repository root.
 */
export function publish(
  resultsFile: string,
  repo: string,
  opts: PublishOptions = {},
): { written: string[] } {
  const raw: unknown = JSON.parse(readFileSync(resultsFile, 'utf8'))
  const run = parseEvalRun(raw)
  if (
    opts.expectModel !== undefined &&
    (run.models.length !== 1 || run.models[0] !== opts.expectModel)
  )
    throw new Error(
      `eval results are for ${JSON.stringify(run.models)}, not ${JSON.stringify([opts.expectModel])}`,
    )
  if (opts.runFile !== undefined) checkAgainstRun(run, opts.runFile)
  if (
    opts.partial !== true &&
    (!sameSet(run.tasks, TASK_IDS) || !sameSet(run.arms, PUBLISHED_ARMS))
  )
    throw new Error(
      `eval results cover tasks ${JSON.stringify(run.tasks)} and arms ${JSON.stringify(run.arms)}, ` +
        'not every published task and arm: a pilot or subset run would replace the headline, so it ' +
        'is not published (--partial publishes it locally)',
    )
  const now = (opts.now ?? new Date()).getTime()
  if (Date.parse(run.date) > now + CLOCK_SKEW_MS)
    throw new Error(
      `eval results: date ${JSON.stringify(run.date)} is in the future, so it would stay latest`,
    )
  const state = validity(run)
  if (state !== 'valid')
    throw new Error(`eval results are ${state}, not published: ${whyNotValid(run)}`)

  const resultsDir = resolve(repo, RESULTS_DIR)
  const name = freeName(resultsDir, run)
  const resultsPath = assertInside(resultsDir, join(resultsDir, name))

  // Dropped by identity, not file name, so a re-publish never counts the run twice.
  const entries = withoutDuplicates(committedRuns(resultsDir)).filter(
    (e) => identity(e.run) !== identity(run),
  )
  entries.push({ file: name, run, day: name.slice(0, 10) })

  const latest = latestRun(entries)
  if (latest === null) throw new Error('eval results: no valid run to publish')
  const files = [
    [resultsPath, `${JSON.stringify(run, null, 2)}\n`],
    [join(repo, EVALS_JSON), `${JSON.stringify(buildEvalsJson(entries), null, 2)}\n`],
    [
      join(repo, DOC),
      evalDoc(latest.run, latest.files.join(', '), { rows: latest.rows, sources: latest.sources }),
    ],
  ] as const

  for (const [path, content] of files) {
    mkdirSync(resolve(path, '..'), { recursive: true })
    writeFileSync(path, content)
  }
  return { written: [`${RESULTS_DIR}/${name}`, EVALS_JSON, DOC] }
}
