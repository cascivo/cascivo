import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { parseBranch } from './grade-config.ts'
import { buildReport, parseCosts, renderMarkdown, reportJson } from './grade-report.ts'
import {
  assertOnBase,
  defaultRepo,
  gradeBranches,
  realGit,
  realScorer,
  scorerWith,
  type GradeDeps,
} from './grade-run.ts'

/** `--branches` is a file with one branch per line, or (if no such file) a comma list. */
function readBranches(arg: string): string[] {
  let text = arg
  try {
    text = readFileSync(arg, 'utf8')
  } catch {
    // Not a file: treat as a comma list.
  }
  const list = text
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter((s) => s !== '' && !s.startsWith('#'))
  if (list.length === 0) throw new Error('--branches: no branches given')
  for (const b of list) parseBranch(b)
  return [...new Set(list)]
}

export async function main(
  argv: string[],
  write: (s: string) => void = (s) => process.stdout.write(s),
  deps: Partial<GradeDeps> = {},
): Promise<number> {
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        branches: { type: 'string' },
        costs: { type: 'string' },
        out: { type: 'string', default: 'session-grade' },
        repo: { type: 'string' },
        'install-env': { type: 'string' },
      },
    })
    if (values.branches === undefined || values.costs === undefined)
      throw new Error(
        'usage: grade-cli --branches <file|a,b> --costs costs.json [--out dir] [--repo path] [--install-env A,B]',
      )
    const branches = readBranches(values.branches)
    const installEnv = (values['install-env'] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s !== '')
    const costsRaw: unknown = JSON.parse(readFileSync(values.costs, 'utf8'))
    const costs = parseCosts(costsRaw)
    // Fail on missing costs before spending minutes building apps.
    const missing = branches.filter((b) => costs[b] === undefined)
    if (missing.length > 0)
      throw new Error(
        `missing cost entries for ${missing.length} branch(es):\n  ${missing.join('\n  ')}`,
      )
    const full: GradeDeps = {
      git: deps.git ?? realGit,
      scorer: deps.scorer ?? (installEnv.length > 0 ? scorerWith({ installEnv }) : realScorer),
      repo: resolve(values.repo ?? deps.repo ?? defaultRepo()),
      ...(deps.base === undefined ? {} : { base: deps.base }),
    }
    const baseSha = await assertOnBase(full)
    const results = await gradeBranches(branches, full)
    const report = buildReport(results, costs, { baseSha })
    const outDir = resolve(values.out)
    mkdirSync(outDir, { recursive: true })
    const md = renderMarkdown(report)
    writeFileSync(join(outDir, 'report.json'), reportJson(report))
    writeFileSync(join(outDir, 'report.md'), md)
    write(md)
    return 0
  } catch (e) {
    write(`error: ${e instanceof Error ? e.message : String(e)}\n`)
    return 1
  }
}

/** `file://${argv1}` breaks on spaces and other characters that a file URL percent-encodes. */
export const isEntry = (metaUrl: string, argv1: string | undefined): boolean =>
  argv1 !== undefined && metaUrl === pathToFileURL(argv1).href

if (isEntry(import.meta.url, process.argv[1])) process.exitCode = await main(process.argv.slice(2))
