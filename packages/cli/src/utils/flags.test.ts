import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COMMAND_FLAGS, unknownFlagMessage, unknownFlags, type FlagSpec } from './flags.js'

const SPEC: FlagSpec = { switches: ['--dry-run', '--yes', '-y'], values: ['--pm', '--font-body'] }

describe('unknownFlags', () => {
  it.each([
    [['button', '--dry-run', '-y'], []],
    [['button', '--dryrun'], ['--dryrun']],
    [['--pm', 'bun', 'button'], []],
    [['--pm=bun', 'button'], []],
    [
      ['-x', '--nope=1'],
      ['-x', '--nope'],
    ],
    // A value that looks like a short flag is still the value (a font stack).
    [['--font-body', '-apple-system, sans-serif'], []],
    // `-` (stdin) and negative numbers are not options; `--` ends them.
    [['-', '-1', '--', '--anything'], []],
    [['--help'], []],
    [['-h'], []],
  ])('%j → %j', (args, expected) => {
    expect(unknownFlags(args, SPEC)).toEqual(expected)
  })

  it('suggests the nearest real option', () => {
    expect(unknownFlagMessage('add', '--dryrun', SPEC)).toContain('Did you mean --dry-run?')
    expect(unknownFlagMessage('add', '--zzzzzz', SPEC)).not.toContain('Did you mean')
  })
})

interface SpecOption {
  name: string
  aliases?: string[]
  value?: unknown
}
interface SpecBody {
  name: string
  options?: SpecOption[]
  commands?: SpecBody[]
}

/** The `{ switches, values }` cmdspec.json declares for one command and its subcommands. */
function declared(body: SpecBody): { switches: string[]; values: string[] } {
  const switches = new Set<string>()
  const values = new Set<string>()
  const visit = (b: SpecBody): void => {
    for (const option of b.options ?? []) {
      for (const name of [option.name, ...(option.aliases ?? [])]) {
        ;(option.value === undefined ? switches : values).add(name)
      }
    }
    for (const child of b.commands ?? []) visit(child)
  }
  visit(body)
  return { switches: [...switches].sort(), values: [...values].sort() }
}

describe('COMMAND_FLAGS matches cmdspec.json', () => {
  const spec: unknown = JSON.parse(
    readFileSync(join(import.meta.dirname, '../../cmdspec.json'), 'utf8'),
  )
  const commands: unknown =
    typeof spec === 'object' && spec !== null ? Reflect.get(spec, 'commands') : undefined
  if (!Array.isArray(commands)) throw new Error('cmdspec.json has no commands array')
  const bodies = commands.filter(
    (c: unknown): c is SpecBody =>
      typeof c === 'object' && c !== null && typeof Reflect.get(c, 'name') === 'string',
  )

  // `tokens` is a hidden stub: in neither the root help nor cmdspec.json.
  it('covers every documented command', () => {
    expect(
      Object.keys(COMMAND_FLAGS)
        .filter((c) => c !== 'tokens')
        .sort(),
    ).toEqual(bodies.map((b) => b.name).sort())
  })

  for (const body of bodies) {
    it(`${body.name}: same switches and value options`, () => {
      const ours = COMMAND_FLAGS[body.name]
      expect(ours).toBeDefined()
      expect({
        switches: [...(ours?.switches ?? [])].sort(),
        values: [...(ours?.values ?? [])].sort(),
      }).toEqual(declared(body))
    })
  }
})
