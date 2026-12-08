import { describe, expect, it } from 'vitest'
import { cliPackage } from './run-cli.js'
import { designCheck, designPlan } from './design.js'

function spawned(status: number | null, stdout: string, stderr = '') {
  const calls: { command: string; args: string[]; cwd?: string }[] = []
  const spawn = (command: string, args: string[], options: { encoding: 'utf8'; cwd?: string }) => {
    calls.push({ command, args, ...(options.cwd ? { cwd: options.cwd } : {}) })
    return { status, stdout, stderr }
  }
  return { spawn, calls }
}

const SCORE =
  'score 90/100 — mobile 100 · a11y 100 · contrast 50 · tokens 100 · hierarchy 100 — 1 error, 0 warnings'

describe('designPlan', () => {
  it('runs `cascivo design plan` with the brief as one argument', () => {
    const { spawn, calls } = spawned(0, '# plan: pricing (score 7.2)\n@title "x"\n')
    const plan = designPlan({ brief: 'a pricing page; rm -rf /', cwd: '/app' }, spawn)
    expect(calls).toEqual([
      {
        command: 'npx',
        args: ['-y', cliPackage(), 'design', 'plan', 'a pricing page; rm -rf /'],
        cwd: '/app',
      },
    ])
    expect(plan).toBe('# plan: pricing (score 7.2)\n@title "x"')
  })

  it('passes --format through', () => {
    const { spawn, calls } = spawned(0, '{}')
    designPlan({ brief: 'x', format: 'view' }, spawn)
    expect(calls[0]?.args).toEqual(['-y', cliPackage(), 'design', 'plan', 'x', '--format', 'view'])
  })

  it('refuses a brief the CLI would read as a flag', () => {
    const { spawn, calls } = spawned(0, '')
    expect(() => designPlan({ brief: '--json' }, spawn)).toThrow(/brief/)
    expect(() => designPlan({ brief: '  ' }, spawn)).toThrow(/brief/)
    expect(calls).toEqual([])
  })

  it('throws with the CLI’s own message when it fails', () => {
    const { spawn } = spawned(1, '', 'cascivo design needs @cascivo/design\n')
    expect(() => designPlan({ brief: 'x' }, spawn)).toThrow(/needs @cascivo\/design/)
  })
})

describe('designCheck', () => {
  it('runs `cascivo design check` on the target, with --max', () => {
    const { spawn, calls } = spawned(0, `${SCORE.replace('1 error', '0 errors')}\n`)
    const result = designCheck({ target: 'http://localhost:5173', max: 5, cwd: '/app' }, spawn)
    expect(calls).toEqual([
      {
        command: 'npx',
        args: ['-y', cliPackage(), 'design', 'check', 'http://localhost:5173', '--max', '5'],
        cwd: '/app',
      },
    ])
    expect(result.passed).toBe(true)
  })

  it('passes --storage-state, and refuses one that reads as a flag', () => {
    const { spawn, calls } = spawned(0, SCORE)
    designCheck({ target: 'http://x', storageState: 'auth.json' }, spawn)
    expect(calls[0]?.args.slice(-2)).toEqual(['--storage-state', 'auth.json'])
    expect(() => designCheck({ target: 'http://x', storageState: '--max' }, spawn)).toThrow(
      /storageState/,
    )
  })

  it('reports a page with errors as a result, not a failure', () => {
    const report = `${SCORE}\nerror contrast p — too low → color: #6f6f6f`
    const { spawn } = spawned(1, report)
    expect(designCheck({ target: 'page.html' }, spawn)).toEqual({ passed: false, report })
  })

  it('throws when the check could not run', () => {
    const { spawn } = spawned(1, '', 'browserType.launch: Executable doesn’t exist')
    expect(() => designCheck({ target: 'page.html' }, spawn)).toThrow(/Executable/)
  })

  it('refuses a target the CLI would read as a flag', () => {
    const { spawn, calls } = spawned(0, SCORE)
    expect(() => designCheck({ target: '--max' }, spawn)).toThrow(/target/)
    expect(calls).toEqual([])
  })
})
