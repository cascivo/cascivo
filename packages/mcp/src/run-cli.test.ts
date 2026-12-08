import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkCwd, cliPackage, runCli, type SpawnFn } from './run-cli.js'

/** A child process that answers as scripted, or never when `close` is omitted. */
function fakeSpawn(script: { stdout?: string; stderr?: string; close?: number | null }) {
  const calls: { command: string; args: readonly string[]; cwd?: string | undefined }[] = []
  const killed: string[] = []
  const spawn: SpawnFn = (command, args, options) => {
    calls.push({ command, args, cwd: options.cwd })
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      kill: (signal?: NodeJS.Signals) => {
        killed.push(signal ?? 'SIGTERM')
        queueMicrotask(() => child.emit('close', null))
        return true
      },
    })
    queueMicrotask(() => {
      if (script.stdout) child.stdout.emit('data', Buffer.from(script.stdout))
      if (script.stderr) child.stderr.emit('data', Buffer.from(script.stderr))
      if (script.close !== undefined) child.emit('close', script.close)
    })
    return child
  }
  return { spawn, calls, killed }
}

describe('cliPackage', () => {
  it('pins the CLI to the version built alongside this server', () => {
    const cli = JSON.parse(
      readFileSync(join(import.meta.dirname, '../../cli/package.json'), 'utf8'),
    ) as { version: string }
    expect(cliPackage()).toBe(`cascivo@${cli.version}`)
  })
})

describe('runCli', () => {
  it('resolves with the output of a successful run', async () => {
    const { spawn, calls } = fakeSpawn({ stdout: 'Added button.\n', close: 0 })
    const result = await runCli(['-y', 'cascivo@1.0.0', 'add', 'button'], { cwd: '/app', spawn })
    expect(result).toEqual({ ok: true, stdout: 'Added button.\n', stderr: '' })
    expect(calls).toEqual([
      { command: 'npx', args: ['-y', 'cascivo@1.0.0', 'add', 'button'], cwd: '/app' },
    ])
  })

  it('reports a failed run with its stderr', async () => {
    const { spawn } = fakeSpawn({ stderr: 'boom', close: 1 })
    const result = await runCli(['-y', 'cascivo', 'add', 'x'], { spawn })
    expect(result).toMatchObject({ ok: false, message: 'boom' })
  })

  it('kills a run that outlives its timeout and says so', async () => {
    const { spawn, killed } = fakeSpawn({ stdout: 'partial' })
    const result = await runCli(['-y', 'cascivo', 'create', 'acme'], { spawn, timeoutMs: 10 })
    expect(killed).toEqual(['SIGTERM'])
    expect(result.ok).toBe(false)
    expect(result.message).toMatch(/cascivo create timed out after 0\.01 s and was stopped/)
  })
})

describe('checkCwd', () => {
  it('accepts an absolute existing directory', () => {
    expect(checkCwd(import.meta.dirname)).toBeUndefined()
  })

  it.each([
    ['relative', 'packages/mcp', /absolute/],
    ['missing', '/no/such/dir/xyz', /does not exist/],
    ['a file', join(import.meta.dirname, 'run-cli.test.ts'), /not a directory/],
  ])('rejects a %s path', (_, cwd, message) => {
    expect(checkCwd(cwd)).toMatch(message)
  })
})
