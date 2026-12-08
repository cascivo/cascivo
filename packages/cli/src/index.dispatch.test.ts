/**
 * How `run` dispatches: argument checks, warnings and exit codes that live in index.ts.
 * The commands that would touch the network or install packages are mocked, so every case
 * is deterministic and offline.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const add = vi.fn(async () => {})
vi.mock('./commands/add.js', () => ({ add }))

const { run } = await import('./index.js')

let cwd: string
let warnings: string[]

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'cascivo-dispatch-'))
  vi.spyOn(process, 'cwd').mockReturnValue(cwd)
  warnings = []
  vi.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => {
    warnings.push(a.join(' '))
  })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  add.mockClear()
  process.exitCode = undefined
})

afterEach(() => {
  vi.restoreAllMocks()
  process.exitCode = undefined
  rmSync(cwd, { recursive: true, force: true })
})

describe('add without a package.json', () => {
  it('warns but still runs', async () => {
    await run(['add', 'button'])
    expect(warnings.join('\n')).toContain('No package.json')
    expect(add).toHaveBeenCalledOnce()
    expect(process.exitCode).toBeUndefined()
  })

  it('stays quiet in a project root', async () => {
    writeFileSync(join(cwd, 'package.json'), '{"name":"app"}')
    await run(['add', 'button'])
    expect(warnings.join('\n')).not.toContain('No package.json')
  })
})
