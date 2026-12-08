import { suggestNames } from './suggest.js'

/** The options one command accepts: switches, and options that take a value. */
export interface FlagSpec {
  readonly switches: readonly string[]
  readonly values: readonly string[]
}

/** Accepted by every command (the dispatcher answers them before the command runs). */
const GLOBAL_FLAGS = ['--help', '-h']

/**
 * Every option each command accepts, across its subcommands. It mirrors cmdspec.json, which
 * `utils/flags.test.ts` holds it to: a flag the CLI accepts and the spec omits (or the reverse)
 * fails there. A misspelt flag used to be ignored, so `add button --dryrun` really installed.
 */
export const COMMAND_FLAGS: Readonly<Record<string, FlagSpec>> = {
  create: {
    switches: ['--workspace', '--yes', '-y'],
    values: [
      '--framework',
      '--runtime',
      '--example',
      '--auth',
      '--template',
      '--from',
      '--theme',
      '--sections',
      '--package-manager',
      '--pm',
    ],
  },
  init: {
    switches: ['--no-install', '--yes', '-y'],
    values: ['--theme', '--package-manager', '--pm'],
  },
  add: {
    switches: ['--dry-run', '--no-install', '--yes', '-y'],
    values: ['--package-manager', '--pm'],
  },
  list: { switches: ['--installed', '--json'], values: [] },
  update: { switches: ['--check', '--yes', '-y'], values: [] },
  search: { switches: ['--json'], values: ['--registry'] },
  view: { switches: [], values: [] },
  theme: { switches: ['--dry-run'], values: ['--from', '--out'] },
  eject: { switches: ['--dry-run'], values: ['--tokens', '--scope', '--out'] },
  generate: { switches: [], values: ['--out', '--components-dir', '--from'] },
  doctor: { switches: ['--ci', '--drift'], values: [] },
  audit: { switches: ['--ai', '--fix', '--json', '--verbose'], values: ['--level', '--contract'] },
  design: {
    switches: ['--json', '--force'],
    values: [
      '--max',
      '--design',
      '--storage-state',
      '--width',
      '--out',
      '--format',
      '--theme',
      '--accent',
      '--primary',
      '--background',
      '--surface',
      '--text',
      '--font-display',
      '--font-body',
      '--signature',
      '--composition',
      '--dir',
      '--seed',
      '--mode',
      '--name',
    ],
  },
  mcp: { switches: ['--dry-run'], values: ['--client'] },
  app: { switches: [], values: ['--block'] },
  registry: { switches: [], values: ['--in', '--out'] },
  template: { switches: [], values: ['--category', '--framework', '--components', '--repo'] },
  email: { switches: ['--refresh', '--no-allowlist', '--check-links'], values: ['--data'] },
  tokens: { switches: [], values: [] },
}

/** A token that names an option: `--dry-run`, `-y`, `--pm=bun`; never `-` (stdin) or `-1`. */
function isFlagToken(token: string): boolean {
  return /^--?[a-z]/i.test(token)
}

/**
 * The options in `args` that `spec` does not accept, in order. A value option's value is
 * skipped the way `flagValue` reads it (the next token unless it starts with `--`), so a font
 * stack such as `-apple-system` after `--font-body` is a value, not a flag. `--` ends options.
 */
export function unknownFlags(args: readonly string[], spec: FlagSpec): string[] {
  const unknown: string[] = []
  for (let i = 0; i < args.length; i++) {
    const token = args[i]!
    if (token === '--') break
    if (!isFlagToken(token)) continue
    const [name = token, inlineValue] = token.split('=', 2)
    if (spec.values.includes(name)) {
      const next = args[i + 1]
      if (inlineValue === undefined && next !== undefined && !next.startsWith('--')) i++
      continue
    }
    if (spec.switches.includes(name) || GLOBAL_FLAGS.includes(name)) continue
    unknown.push(name)
  }
  return unknown
}

/** The error for an option `command` does not accept, with the nearest real one when close. */
export function unknownFlagMessage(command: string, flag: string, spec: FlagSpec): string {
  const near = suggestNames(flag, [...spec.switches, ...spec.values], 1)
  const hint = near.length > 0 ? ` Did you mean ${near[0]}?` : ''
  return `Unknown option "${flag}" for "cascivo ${command}".${hint} Run "cascivo ${command} --help" for its options.`
}
