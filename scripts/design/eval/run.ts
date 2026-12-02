/**
 * The `@cascivo/design` eval harness: does the cascivo-design flow (plan + check loop) give a
 * better page, sooner, than a design-quality prompt alone?
 *
 * The pages are written by model subagents, which this script cannot start: it only does the
 * deterministic parts, so the numbers do not depend on who ran it.
 *
 *   node scripts/design/eval/run.ts setup <out> [--runs N]  kit + one prompt per arm, brief, run
 *   node scripts/design/eval/run.ts fix <out> <cell> <n>    arm A: check, write fix prompt n
 *   node scripts/design/eval/run.ts judge <out>             blind screenshot pairs + judge prompts
 *   node scripts/design/eval/run.ts score <out> [--md]      check every snapshot, write results
 *
 * A cell is `<brief>-<run>`, e.g. `pricing-2`.
 *
 * Needs a build first (`pnpm build`); `CASCIVO_CHROMIUM` picks the browser when Playwright's
 * own is not installed. See README.md in this directory.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..', '..')
const CLI = join(ROOT, 'packages/cli/bin/cascivo.mjs')
const SKILL = join(ROOT, 'skills/cascivo-design')

/** Fix rounds each arm may use; the skill's own cap. */
export const MAX_ROUNDS = 3

/** Units worth listing for static pages: no behaviour tier, and common in the six briefs. */
const KIT_UNITS = [
  'alert',
  'avatar',
  'badge',
  'breadcrumb',
  'button',
  'card',
  'checkbox',
  'empty-state',
  'field',
  'heading',
  'input',
  'label',
  'link',
  'native-select',
  'page-header',
  'progress-bar',
  'radio',
  'search',
  'separator',
  'skeleton',
  'stat',
  'steps',
  'tag',
  'textarea',
]

interface Brief {
  id: string
  brief: string
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function parseBriefs(raw: unknown): Brief[] {
  if (!Array.isArray(raw)) throw new Error('briefs.json must be an array')
  return raw.map((b) => {
    if (!isRecord(b) || typeof b['id'] !== 'string' || typeof b['brief'] !== 'string') {
      throw new Error('each brief needs a string id and a string brief')
    }
    if (!/^[a-z0-9-]+$/.test(b['id'])) throw new Error(`brief id "${b['id']}" must be a slug`)
    return { id: b['id'], brief: b['brief'] }
  })
}

function briefs(): Brief[] {
  return parseBriefs(JSON.parse(readFileSync(join(HERE, 'briefs.json'), 'utf8')) as unknown)
}

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{([A-Z]+)\}\}/g, (whole, key: string) => values[key] ?? whole)
}

// ---------- kit: one stylesheet and a short reference, the same for both arms ----------

function read(path: string): string {
  if (!existsSync(path)) throw new Error(`${path} is missing: run \`pnpm build\` first`)
  return readFileSync(path, 'utf8')
}

/** Tokens + light theme + every `cv-*` unit, flattened so the page needs one `<link>`. */
function kitCss(): string {
  const tokens = join(ROOT, 'packages/tokens/src')
  const inline = (file: string): string =>
    read(file).replace(/@import\s+['"]\.\/([\w.-]+)['"];?/g, (_, name: string) =>
      inline(join(tokens, name)),
    )
  const theme = read(join(ROOT, 'packages/themes/src/light.css')).replace(
    /@import\s+['"]@cascivo\/tokens['"];?/,
    '',
  )
  return [
    inline(join(tokens, 'index.css')),
    theme,
    read(join(ROOT, 'packages/css/dist/cascivo.css')),
  ].join('\n')
}

function kitDoc(css: string): string {
  const contract: unknown = JSON.parse(read(join(ROOT, 'packages/css/contract.json')))
  const units = isRecord(contract) && isRecord(contract['units']) ? contract['units'] : {}
  const lines: string[] = []
  for (const name of KIT_UNITS) {
    const unit = units[name]
    if (!isRecord(unit) || !isRecord(unit['classes']) || !isRecord(unit['anatomy'])) continue
    const root = isRecord(unit['anatomy']['root']) ? unit['anatomy']['root'] : {}
    const data = isRecord(root['data']) ? root['data'] : {}
    const attrs = Object.entries(data)
      .filter(([key]) => key === 'data-variant' || key === 'data-size')
      .map(([key, values]) => `${key}=${Array.isArray(values) ? values.join('|') : ''}`)
    const parts = Object.values(unit['classes']).filter(
      (c): c is string => typeof c === 'string' && c !== root['class'],
    )
    lines.push(
      `- \`${String(root['class'])}\`${attrs.length ? ` [${attrs.join(' ')}]` : ''}` +
        (parts.length ? `: ${parts.map((p) => p.replace(`cv-${name}-`, '-')).join(' ')}` : ''),
    )
  }
  const names = (prefix: string): string =>
    [...new Set(css.match(new RegExp(`--cascivo-${prefix}-[a-z0-9-]+(?=\\s*:)`, 'g')) ?? [])]
      .map((n) => n.replace(`--cascivo-${prefix}-`, ''))
      .join(' ')
  return `# Kit

\`cascivo.css\`: cascivo tokens, the light theme and every \`cv-*\` component class.

## Tokens (\`var(--cascivo-<group>-<name>)\`)

- space: ${names('space')} (step x 0.25rem)
- text: ${names('text')}
- radius: ${names('radius')}
- color: ${names('color')}
- font: ${names('font')}

## Component classes

Root class, then \`[data-*]\` variants, then part classes (\`-label\` = \`cv-<unit>-label\`).

${lines.join('\n')}

\`\`\`html
<button class="cv-button-button" data-variant="primary" data-size="md">
  <span class="cv-button-label">Save</span>
</button>
\`\`\`

Component CSS is in \`@layer cascivo.component\`; your own CSS wins without \`!important\`.
`
}

/** The command a builder runs; carries the browser override so its checks match ours. */
function cliCommand(): string {
  const chromium = process.env['CASCIVO_CHROMIUM']
  return `${chromium ? `CASCIVO_CHROMIUM=${chromium} ` : ''}node ${CLI}`
}

/** `pricing-2` → brief `pricing`, run 2. */
export function parseCell(cell: string): { id: string; run: number } {
  const m = /^([a-z0-9-]+)-(\d+)$/.exec(cell)
  if (!m) throw new Error(`cell "${cell}" must be <brief>-<run>, e.g. pricing-2`)
  return { id: m[1]!, run: Number(m[2]) }
}

function setup(out: string, runs: number): void {
  if (!Number.isInteger(runs) || runs < 1 || runs > 9) throw new Error('--runs must be 1-9')
  const kit = join(out, 'kit')
  mkdirSync(kit, { recursive: true })
  const css = kitCss()
  writeFileSync(join(kit, 'cascivo.css'), css)
  writeFileSync(join(kit, 'KIT.md'), kitDoc(css))
  for (const arm of ['a', 'b'] as const) {
    const template = readFileSync(join(HERE, 'prompts', `arm-${arm}.md`), 'utf8')
    for (const { id, brief } of briefs()) {
      for (let run = 1; run <= runs; run++) {
        const dir = join(out, arm, `${id}-${run}`)
        mkdirSync(dir, { recursive: true })
        writeFileSync(
          join(dir, 'prompt.md'),
          fill(template, { DIR: dir, KIT: kit, BRIEF: brief, SKILL, CLI: cliCommand() }),
        )
      }
    }
  }
  console.log(`kit and ${briefs().length * 2 * runs} prompts written under ${out}`)
}

// ---------- check ----------

interface Checked {
  errors: number
  warnings: number
  score: number
  text: string
}

/**
 * Both arms are scored the same way: a `DESIGN.md` beside the page is that page's declared
 * direction (arm A has none; custom properties on its `:root` count for it all the same).
 */
function checkArgs(file: string): string[] {
  const designMd = join(dirname(file), 'DESIGN.md')
  return ['design', 'check', file, ...(existsSync(designMd) ? ['--design', designMd] : [])]
}

function runCheck(file: string, withText = false): Checked {
  const run = spawnSync('node', [CLI, ...checkArgs(file), '--json'], { encoding: 'utf8' })
  let parsed: unknown
  try {
    parsed = JSON.parse(run.stdout)
  } catch {
    throw new Error(`design check ${file} failed: ${run.stderr.trim() || run.stdout.trim()}`)
  }
  const findings =
    isRecord(parsed) && Array.isArray(parsed['findings']) ? parsed['findings'].filter(isRecord) : []
  const score = isRecord(parsed) && isRecord(parsed['score']) ? parsed['score']['total'] : undefined
  if (typeof score !== 'number') throw new Error(`design check ${file}: no score in the report`)
  const text = withText
    ? spawnSync('node', [CLI, ...checkArgs(file), '--max', '40'], {
        encoding: 'utf8',
      }).stdout.trim()
    : ''
  return {
    errors: findings.filter((f) => f['level'] === 'error').length,
    warnings: findings.filter((f) => f['level'] === 'warn').length,
    score,
    text,
  }
}

/** Arm A never runs the tool itself: the harness checks and hands back the findings. */
function fix(out: string, cell: string, round: number): void {
  const { id } = parseCell(cell)
  const brief = briefs().find((b) => b.id === id)
  if (!brief) throw new Error(`unknown brief "${id}"`)
  if (!Number.isInteger(round) || round < 1 || round > MAX_ROUNDS) {
    throw new Error(`round must be 1-${MAX_ROUNDS}`)
  }
  const dir = join(out, 'a', cell)
  const checked = runCheck(join(dir, 'page.html'), true)
  if (checked.errors === 0) {
    console.log(`a/${cell}: no errors (score ${checked.score}); no fix round needed`)
    return
  }
  const prompt = fill(readFileSync(join(HERE, 'prompts', 'arm-a-fix.md'), 'utf8'), {
    DIR: dir,
    KIT: join(out, 'kit'),
    BRIEF: brief.brief,
    ROUND: String(round),
    FINDINGS: checked.text,
  })
  writeFileSync(join(dir, `fix.r${round}.md`), prompt)
  console.log(`a/${cell}: ${checked.errors} errors; wrote ${join(dir, `fix.r${round}.md`)}`)
}

// ---------- score ----------

interface Row {
  arm: 'a' | 'b'
  id: string
  /** Which repeat of the brief this is, from 1. */
  run: number
  /** One entry per snapshot, round 0 first. */
  rounds: { errors: number; warnings: number; score: number }[]
  /** First round with zero errors; null when the cap was reached with errors left. */
  roundsToClean: number | null
  finalScore: number
  finalErrors: number
  /** Bytes of the final page: a size proxy, not model tokens. */
  pageBytes: number
  /** Model tokens the builder used, when `tokens.json` records them. */
  tokens: number | null
}

export function roundsToClean(errors: readonly number[]): number | null {
  const index = errors.indexOf(0)
  return index === -1 ? null : index
}

function tokensFor(out: string): Record<string, number> {
  const file = join(out, 'tokens.json')
  if (!existsSync(file)) return {}
  const raw: unknown = JSON.parse(readFileSync(file, 'utf8'))
  if (!isRecord(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === 'number'),
  )
}

/** The cells an arm has on disk, in brief order then run order. */
function cells(out: string, arm: 'a' | 'b'): { id: string; run: number }[] {
  const dir = join(out, arm)
  if (!existsSync(dir)) return []
  const found = readdirSync(dir).flatMap((name) => {
    try {
      return [parseCell(name)]
    } catch {
      return []
    }
  })
  const order = briefs().map((b) => b.id)
  return found
    .filter((c) => order.includes(c.id))
    .sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id) || x.run - y.run)
}

function score(out: string): Row[] {
  const tokens = tokensFor(out)
  const rows: Row[] = []
  for (const arm of ['a', 'b'] as const) {
    for (const { id, run } of cells(out, arm)) {
      const dir = join(out, arm, `${id}-${run}`)
      const final = join(dir, 'page.html')
      if (!existsSync(final)) continue
      const rounds: Row['rounds'] = []
      for (let n = 0; n <= MAX_ROUNDS; n++) {
        const snapshot = join(dir, `page.r${n}.html`)
        if (!existsSync(snapshot)) break
        const { errors, warnings, score: total } = runCheck(snapshot)
        rounds.push({ errors, warnings, score: total })
      }
      const last = runCheck(final)
      rows.push({
        arm,
        id,
        run,
        rounds,
        roundsToClean: roundsToClean(rounds.map((r) => r.errors)),
        finalScore: last.score,
        finalErrors: last.errors,
        pageBytes: statSync(final).size,
        tokens: tokens[`${arm}/${id}-${run}`] ?? null,
      })
    }
  }
  return rows
}

/** Mean, sample standard deviation and range of a set of runs. */
export function stats(values: readonly number[]): {
  n: number
  mean: number
  sd: number
  min: number
  max: number
} {
  const n = values.length
  if (n === 0) return { n: 0, mean: Number.NaN, sd: Number.NaN, min: Number.NaN, max: Number.NaN }
  const mean = values.reduce((a, b) => a + b, 0) / n
  const sd = n < 2 ? 0 : Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1))
  return { n, mean, sd, min: Math.min(...values), max: Math.max(...values) }
}

/** `mean ± sd (min-max)`, or `-` when there is nothing. */
function spread(values: readonly number[], digits = 1): string {
  const s = stats(values)
  if (s.n === 0) return '-'
  return `${s.mean.toFixed(digits)} ± ${s.sd.toFixed(digits)} (${s.min}-${s.max})`
}

/** One row per brief, every run of it pooled, then one row over all cells. */
export function markdown(rows: readonly Row[]): string {
  const cell = (set: readonly Row[]): string[] => {
    if (set.length === 0) return ['-', '-', '-', '-', '-']
    const first = set.flatMap((r) => (r.rounds[0] ? [r.rounds[0].score] : []))
    const capped = set.filter((r) => r.roundsToClean === null).length
    // A cell that never got clean counts as one round past the cap.
    const rounds = stats(set.map((r) => r.roundsToClean ?? MAX_ROUNDS + 1))
    const tokens = set.flatMap((r) => (r.tokens === null ? [] : [r.tokens]))
    return [
      spread(first),
      spread(set.map((r) => r.finalScore)),
      `${rounds.mean.toFixed(2)}${capped ? ` (${capped} >${MAX_ROUNDS})` : ''}`,
      tokens.length ? `${Math.round(stats(tokens).mean / 1000)}k` : '-',
      (stats(set.map((r) => r.pageBytes)).mean / 1024).toFixed(1),
    ]
  }
  const of = (arm: 'a' | 'b', id?: string): Row[] =>
    rows.filter((r) => r.arm === arm && (id === undefined || r.id === id))
  const ids = [...new Set(rows.map((r) => r.id))]
  const head =
    '| Brief | n | A first try | A final | A rounds | A tokens | A KB | B first try | B final | B rounds | B tokens | B KB |\n' +
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  const line = (label: string, id?: string): string =>
    `| ${label} | ${of('a', id).length}+${of('b', id).length} | ${[...cell(of('a', id)), ...cell(of('b', id))].join(' | ')} |`
  return [head, ...ids.map((id) => line(id, id)), line('**all**')].join('\n')
}

// ---------- looks: a blind pairwise judgment on screenshots ----------

type Side = 'L' | 'R'

/**
 * Which side arm A is shown on for a cell. A hash, not a coin: the same run always gives the
 * same layout, and the judge, who never sees this file or the key, cannot infer it.
 */
export function sideOfA(cell: string): Side {
  const byte = createHash('sha256').update(`design-eval:${cell}`).digest()[0] ?? 0
  return byte % 2 === 0 ? 'L' : 'R'
}

export interface Verdict {
  run: number
  winner: Side | 'tie'
  reason: string
}

/** A verdict file is written by a model: keep only entries of the right shape. */
export function parseVerdicts(raw: unknown): Verdict[] {
  if (!Array.isArray(raw)) throw new Error('verdict.json must be an array')
  return raw.flatMap((v) => {
    if (!isRecord(v)) return []
    const { run, winner, reason } = v
    if (typeof run !== 'number' || !Number.isInteger(run) || run < 1) return []
    if (winner !== 'L' && winner !== 'R' && winner !== 'tie') return []
    return [{ run, winner, reason: typeof reason === 'string' ? reason.slice(0, 300) : '' }]
  })
}

export interface Looks {
  id: string
  a: number
  b: number
  tie: number
}

/** Un-blind the verdicts of one brief. */
export function tally(id: string, verdicts: readonly Verdict[]): Looks {
  const out: Looks = { id, a: 0, b: 0, tie: 0 }
  for (const v of verdicts) {
    if (v.winner === 'tie') out.tie++
    else if (v.winner === sideOfA(`${id}-${v.run}`)) out.a++
    else out.b++
  }
  return out
}

export function looksMarkdown(looks: readonly Looks[]): string {
  const total = looks.reduce((t, l) => ({ a: t.a + l.a, b: t.b + l.b, tie: t.tie + l.tie }), {
    a: 0,
    b: 0,
    tie: 0,
  })
  return [
    '| Brief | A wins | B wins | Ties |',
    '| --- | --- | --- | --- |',
    ...looks.map((l) => `| ${l.id} | ${l.a} | ${l.b} | ${l.tie} |`),
    `| **all** | ${total.a} | ${total.b} | ${total.tie} |`,
  ].join('\n')
}

/** Screenshot every finished pair with `design see`, unlabelled, and write one prompt per brief. */
function judge(out: string): void {
  const template = readFileSync(join(HERE, 'prompts', 'judge.md'), 'utf8')
  const key: Record<string, { L: 'a' | 'b'; R: 'a' | 'b' }> = {}
  let pairs = 0
  for (const { id, brief } of briefs()) {
    const dir = join(out, 'judge', id)
    const runs: number[] = []
    for (const { id: cellId, run } of cells(out, 'a')) {
      if (cellId !== id) continue
      const cell = `${id}-${run}`
      const pages = { a: join(out, 'a', cell, 'page.html'), b: join(out, 'b', cell, 'page.html') }
      if (!existsSync(pages.a) || !existsSync(pages.b)) continue
      mkdirSync(dir, { recursive: true })
      const left = sideOfA(cell) === 'L' ? 'a' : 'b'
      const right = left === 'a' ? 'b' : 'a'
      key[cell] = { L: left, R: right }
      for (const [side, arm] of [
        ['L', left],
        ['R', right],
      ] as const) {
        const shot = spawnSync(
          'node',
          [CLI, 'design', 'see', pages[arm], '--out', join(dir, `run${run}-${side}.png`)],
          { encoding: 'utf8' },
        )
        if (shot.status !== 0) throw new Error(`design see ${pages[arm]}: ${shot.stderr.trim()}`)
      }
      runs.push(run)
      pairs++
    }
    if (runs.length === 0) continue
    writeFileSync(
      join(dir, 'prompt.md'),
      fill(template, {
        DIR: dir,
        BRIEF: brief,
        PAIRS: runs.map((r) => `- pair ${r}: run${r}-L.png and run${r}-R.png`).join('\n'),
      }),
    )
  }
  // Beside the judge directory, not in it: a judge is told to read only its own directory.
  writeFileSync(join(out, 'judge-key.json'), `${JSON.stringify(key, null, 2)}\n`)
  console.log(`${pairs} pairs written under ${join(out, 'judge')}`)
}

function looks(out: string): Looks[] {
  const result: Looks[] = []
  for (const { id } of briefs()) {
    const file = join(out, 'judge', id, 'verdict.json')
    if (!existsSync(file)) continue
    result.push(tally(id, parseVerdicts(JSON.parse(readFileSync(file, 'utf8')) as unknown)))
  }
  return result
}

function main(argv: string[]): void {
  const [command, outArg, ...rest] = argv
  if (!command || !outArg) {
    throw new Error(
      'Usage: run.ts setup <out> [--runs N] | fix <out> <cell> <round> | judge <out> | score <out> [--md]',
    )
  }
  const out = resolve(outArg)
  if (command === 'setup') {
    const at = rest.indexOf('--runs')
    setup(out, at === -1 ? 1 : Number(rest[at + 1]))
  } else if (command === 'fix') fix(out, rest[0] ?? '', Number(rest[1]))
  else if (command === 'judge') judge(out)
  else if (command === 'score') {
    const rows = score(out)
    const seen = looks(out)
    writeFileSync(join(out, 'results.json'), `${JSON.stringify({ rows, looks: seen }, null, 2)}\n`)
    if (rest.includes('--md')) {
      console.log(markdown(rows))
      if (seen.length > 0) console.log(`\n${looksMarkdown(seen)}`)
    } else console.log(JSON.stringify({ rows, looks: seen }, null, 2))
  } else throw new Error(`unknown command "${command}"`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2))
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e))
    process.exitCode = 1
  }
}
