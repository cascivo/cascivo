/**
 * The `@cascivo/design` eval harness: does the cascivo-design flow (plan + check loop) give a
 * better page, sooner, than a design-quality prompt alone?
 *
 * The pages are written by model subagents, which this script cannot start: it only does the
 * deterministic parts, so the numbers do not depend on who ran it.
 *
 *   node scripts/design/eval/run.ts setup <out>            kit + one prompt per arm and brief
 *   node scripts/design/eval/run.ts fix <out> <brief> <n>  arm A: check, write fix prompt n
 *   node scripts/design/eval/run.ts score <out> [--md]     check every snapshot, write results
 *
 * Needs a build first (`pnpm build`); `CASCIVO_CHROMIUM` picks the browser when Playwright's
 * own is not installed. See README.md in this directory.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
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

function setup(out: string): void {
  const kit = join(out, 'kit')
  mkdirSync(kit, { recursive: true })
  const css = kitCss()
  writeFileSync(join(kit, 'cascivo.css'), css)
  writeFileSync(join(kit, 'KIT.md'), kitDoc(css))
  for (const arm of ['a', 'b'] as const) {
    const template = readFileSync(join(HERE, 'prompts', `arm-${arm}.md`), 'utf8')
    for (const { id, brief } of briefs()) {
      const dir = join(out, arm, id)
      mkdirSync(dir, { recursive: true })
      writeFileSync(
        join(dir, 'prompt.md'),
        fill(template, { DIR: dir, KIT: kit, BRIEF: brief, SKILL, CLI: cliCommand() }),
      )
    }
  }
  console.log(`kit and ${briefs().length * 2} prompts written under ${out}`)
}

// ---------- check ----------

interface Checked {
  errors: number
  warnings: number
  score: number
  text: string
}

function runCheck(file: string): Checked {
  const run = spawnSync('node', [CLI, 'design', 'check', file, '--json'], { encoding: 'utf8' })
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
  const text = spawnSync('node', [CLI, 'design', 'check', file, '--max', '40'], {
    encoding: 'utf8',
  }).stdout.trim()
  return {
    errors: findings.filter((f) => f['level'] === 'error').length,
    warnings: findings.filter((f) => f['level'] === 'warn').length,
    score,
    text,
  }
}

/** Arm A never runs the tool itself: the harness checks and hands back the findings. */
function fix(out: string, id: string, round: number): void {
  const brief = briefs().find((b) => b.id === id)
  if (!brief) throw new Error(`unknown brief "${id}"`)
  if (!Number.isInteger(round) || round < 1 || round > MAX_ROUNDS) {
    throw new Error(`round must be 1-${MAX_ROUNDS}`)
  }
  const dir = join(out, 'a', id)
  const checked = runCheck(join(dir, 'page.html'))
  if (checked.errors === 0) {
    console.log(`a/${id}: no errors (score ${checked.score}); no fix round needed`)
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
  console.log(`a/${id}: ${checked.errors} errors; wrote ${join(dir, `fix.r${round}.md`)}`)
}

// ---------- score ----------

interface Row {
  arm: 'a' | 'b'
  id: string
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

function score(out: string): Row[] {
  const tokens = tokensFor(out)
  const rows: Row[] = []
  for (const arm of ['a', 'b'] as const) {
    for (const { id } of briefs()) {
      const dir = join(out, arm, id)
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
        rounds,
        roundsToClean: roundsToClean(rounds.map((r) => r.errors)),
        finalScore: last.score,
        finalErrors: last.errors,
        pageBytes: statSync(final).size,
        tokens: tokens[`${arm}/${id}`] ?? null,
      })
    }
  }
  return rows
}

export function markdown(rows: readonly Row[]): string {
  const cell = (row: Row | undefined): string[] => {
    if (!row) return ['-', '-', '-', '-', '-']
    const first = row.rounds[0]
    return [
      first ? `${first.score} (${first.errors}e)` : '-',
      row.roundsToClean === null ? `>${MAX_ROUNDS}` : String(row.roundsToClean),
      `${row.finalScore} (${row.finalErrors}e)`,
      row.tokens === null ? '-' : `${Math.round(row.tokens / 1000)}k`,
      `${(row.pageBytes / 1024).toFixed(1)}`,
    ]
  }
  const ids = [...new Set(rows.map((r) => r.id))]
  const head =
    '| Brief | A first try | A rounds | A final | A tokens | A KB | B first try | B rounds | B final | B tokens | B KB |\n' +
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  const body = ids.map((id) => {
    const a = rows.find((r) => r.arm === 'a' && r.id === id)
    const b = rows.find((r) => r.arm === 'b' && r.id === id)
    return `| ${id} | ${[...cell(a), ...cell(b)].join(' | ')} |`
  })
  return [head, ...body].join('\n')
}

function main(argv: string[]): void {
  const [command, outArg, ...rest] = argv
  if (!command || !outArg) {
    throw new Error('Usage: run.ts setup <out> | fix <out> <brief> <round> | score <out> [--md]')
  }
  const out = resolve(outArg)
  if (command === 'setup') setup(out)
  else if (command === 'fix') fix(out, rest[0] ?? '', Number(rest[1]))
  else if (command === 'score') {
    const rows = score(out)
    writeFileSync(join(out, 'results.json'), `${JSON.stringify(rows, null, 2)}\n`)
    console.log(rest.includes('--md') ? markdown(rows) : JSON.stringify(rows, null, 2))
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
