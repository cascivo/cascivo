import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { pathToFileURL } from 'node:url'
import { isEntry, main } from './grade-cli.ts'
import type { GitRunner } from './grade-run.ts'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'grade-cli-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const A = 'bakeoff/r1/livo/master-detail/1'
const B = 'bakeoff/r1/react-tanstack/master-detail/1'
const git: GitRunner = async (args, cwd) => {
  if (args[0] === 'worktree' && args[1] === 'add') {
    const { mkdirSync } = await import('node:fs')
    mkdirSync(join(args[3] ?? '', 'apps/bench/agent/baselines/livo/starter'), { recursive: true })
    mkdirSync(join(args[3] ?? '', 'apps/bench/agent/baselines/react-tanstack'), { recursive: true })
  }
  void cwd
  const out =
    args[0] === 'rev-parse' ? (args.includes('--abbrev-ref') ? 'claude/livo-p0a\n' : 'sha\n') : ''
  return { code: 0, stdout: out, stderr: '' }
}
async function run(args: string[]) {
  let out = ''
  const code = await main(args, (s) => (out += s), { git, scorer: async () => 'pass', repo: dir })
  return { code, out }
}

describe('grade-cli', () => {
  it('writes report.json and report.md and prints markdown', async () => {
    const b = join(dir, 'branches.txt')
    writeFileSync(b, `${A}\n${B}\n`)
    const c = join(dir, 'costs.json')
    writeFileSync(
      c,
      JSON.stringify({ [A]: { cost_usd: 1, tokens: 1 }, [B]: { cost_usd: 2, tokens: 1 } }),
    )
    const o = join(dir, 'out')
    const { code, out } = await run(['--branches', b, '--costs', c, '--out', o])
    expect(code).toBe(0)
    expect(out).toContain('EXPLORATORY')
    expect(readFileSync(join(o, 'report.md'), 'utf8')).toBe(out)
    const json = JSON.parse(readFileSync(join(o, 'report.json'), 'utf8'))
    expect(json.arms).toHaveLength(2)
    expect(json.baseSha).toBe('sha')
    expect(json.decision).toBe('incomplete')
  })
  it('accepts a comma list and errors on a missing cost before grading', async () => {
    const c = join(dir, 'costs.json')
    writeFileSync(c, JSON.stringify({ [A]: { cost_usd: 1, tokens: 1 } }))
    const { code, out } = await run([
      '--branches',
      `${A},${B}`,
      '--costs',
      c,
      '--out',
      join(dir, 'o'),
    ])
    expect(code).toBe(1)
    expect(out).toMatch(/missing cost entries for 1 branch[\s\S]*react-tanstack/)
  })
  it('errors on a bad branch and on missing args', async () => {
    const c = join(dir, 'costs.json')
    writeFileSync(c, '{}')
    expect((await run(['--branches', 'nope', '--costs', c])).out).toMatch(/bad branch/)
    expect((await run([])).out).toMatch(/usage/)
  })
})

describe('isEntry', () => {
  it('matches paths that need URL encoding', () => {
    const p = '/tmp/with space/#hash/grade-cli.ts'
    expect(isEntry(pathToFileURL(p).href, p)).toBe(true)
    expect(isEntry(pathToFileURL(p).href, '/tmp/other.ts')).toBe(false)
    expect(isEntry(pathToFileURL(p).href, undefined)).toBe(false)
  })
})
