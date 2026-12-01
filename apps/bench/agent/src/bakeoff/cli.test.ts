import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { main } from './cli.ts'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bakeoff-cli-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

async function run(args: string[], env: Record<string, string> = {}) {
  let out = ''
  const code = await main(args, env, (s) => (out += s))
  return { code, out }
}

describe('bakeoff cli', () => {
  it('dry: same seed gives byte-identical JSON, a different seed does not', async () => {
    const a = join(dir, 'a.json')
    const b = join(dir, 'b.json')
    const c = join(dir, 'c.json')
    await run(['dry', '--out', a, '--attempts', '4', '--seed', '5'])
    await run(['dry', '--out', b, '--attempts', '4', '--seed', '5'])
    await run(['dry', '--out', c, '--attempts', '4', '--seed', '6'])
    expect(readFileSync(a, 'utf8')).toBe(readFileSync(b, 'utf8'))
    expect(readFileSync(a, 'utf8')).not.toBe(readFileSync(c, 'utf8'))
    const doc = JSON.parse(readFileSync(a, 'utf8')) as { records: unknown[]; spentUsd: number }
    expect(doc.records).toHaveLength(6 * 3 * 3 * 4)
  })
  const reg = [
    '--models',
    'fake-a,fake-b,fake-c',
    '--tasks',
    'dry-task-1,dry-task-2,dry-task-3,dry-task-4,dry-task-5,dry-task-6',
  ]
  it(
    'analyze: reads a run and prints the exploratory gate section',
    { timeout: 60_000 },
    async () => {
      const f = join(dir, 'run.json')
      await run(['dry', '--out', f, '--attempts', '6', '--seed', '1'])
      const { code, out } = await run([
        'analyze',
        '--in',
        f,
        ...reg,
        '--attempts',
        '6',
        '--exploratory',
        '--iters',
        '200',
      ])
      expect(code).toBe(0)
      const section = JSON.parse(out) as {
        arms: unknown[]
        gatePass: boolean
        exploratory: boolean
      }
      expect(section.arms).toHaveLength(2)
      expect(section.exploratory).toBe(true)
      expect(section.gatePass).toBe(false)
    },
  )
  it('analyze: the registered parameters cannot be changed from the command line', async () => {
    const f = join(dir, 'run.json')
    await run(['dry', '--out', f, '--attempts', '6'])
    await expect(
      run(['analyze', '--in', f, ...reg, '--attempts', '6', '--iters', '200']),
    ).rejects.toThrow(/--exploratory/)
    await expect(run(['analyze', '--in', f])).rejects.toThrow(/registered/)
  })
  it('power: prints a table for the given assumptions', async () => {
    const { code, out } = await run([
      'power',
      '--pass-b',
      '0.8',
      '--margin',
      '0.15',
      '--cv',
      '0.5',
      '--saving',
      '0.3',
      '--sims',
      '20',
      '--boot',
      '50',
      '--tasks',
      '6',
      '--models',
      '1',
    ])
    expect(code).toBe(0)
    expect(out).toContain('attempts/cell')
    expect(out.trim().split('\n')).toHaveLength(2)
  })
  it('run: refuses without --max-usd and without a key', async () => {
    const base = [
      'run',
      '--models',
      'gpt-4.1',
      '--prompts-dir',
      dir,
      '--scorer',
      join(dir, 's.mjs'),
      '--out',
      join(dir, 'r.json'),
    ]
    await expect(run(base)).rejects.toThrow(/--max-usd/)
    await expect(run([...base, '--max-usd', '5'], {})).rejects.toThrow(/OPENAI_API_KEY/)
  })
  it('rejects unknown subcommands', async () => {
    await expect(run(['nope'])).rejects.toThrow(/Usage/)
  })
})
