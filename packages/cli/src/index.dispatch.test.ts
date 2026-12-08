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

const { checkUsage, run } = await import('./index.js')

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

describe('every usage and validation error exits 1', () => {
  it.each([
    [['add'], 'Usage: cascivo add'],
    [['add', '--dry-run'], 'Usage: cascivo add'],
    [['add', 'button', '--dryrun'], 'Did you mean --dry-run?'],
    [['list', '--instaled'], 'Unknown option "--instaled"'],
    [['update'], 'cascivo update --check'],
    [['update', '--yes'], 'cascivo update --check'],
    [['search'], 'Usage: cascivo search'],
    [['view'], 'Usage: cascivo view'],
    [['view', 'button', '--json'], 'Unknown option "--json" for "cascivo view"'],
    [['init', '--theme', 'nope'], 'Unknown theme "nope"'],
    [['init', '--theme'], '--theme needs a value'],
    [['create', 'app', '--theme=nope', '--yes'], 'Unknown theme "nope"'],
    [['create', 'app', '--bogus'], 'Unknown option "--bogus"'],
    [['audit'], 'Usage: cascivo audit'],
    [['registry'], 'Unknown registry subcommand: (none)'],
    [['registry', 'nope'], 'Unknown registry subcommand: nope'],
    [['template', 'nope'], 'Unknown template subcommand: nope'],
    [['tokens'], 'Unknown tokens subcommand: (none)'],
    [['tokens', 'import', 'tokens.json'], 'not implemented yet'],
    [['nope'], 'Unknown command: nope'],
  ])('%j', async (args, message) => {
    const errors: string[] = []
    vi.mocked(console.error).mockImplementation((...a: unknown[]) => {
      errors.push(a.join(' '))
    })
    await run(args)
    expect(process.exitCode).toBe(1)
    expect(errors.join('\n')).toContain(message)
    expect(add).not.toHaveBeenCalled()
  })

  it('accepts -y as --yes for add', async () => {
    await run(['add', 'button', '-y'])
    expect(add).toHaveBeenCalledWith(
      ['button'],
      expect.anything(),
      expect.objectContaining({ yes: true }),
    )
    expect(process.exitCode).toBeUndefined()
  })

  it('takes a value that looks like a short flag as the value, and themes case-insensitively', () => {
    expect(checkUsage('design', ['init', '--font-body', '-apple-system, sans-serif'])).toBeNull()
    expect(checkUsage('init', ['--theme', 'DARK'])).toBeNull()
  })

  it('keeps the tokens stub out of the root help', async () => {
    const logs: string[] = []
    vi.mocked(console.log).mockImplementation((...a: unknown[]) => {
      logs.push(a.join(' '))
    })
    await run(['--help'])
    expect(logs.join('\n')).not.toContain('tokens import')
  })
})
