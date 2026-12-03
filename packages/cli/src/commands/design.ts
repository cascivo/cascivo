/**
 * `cascivo design` — the command-line face of `@cascivo/design`.
 *
 * This file only parses arguments and prints: every decision about a page lives in the
 * package, so an agent calling the library and a person running the CLI get the same answer.
 */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { flagValue, positionalArgs } from '../utils/args.js'
import { designSkill } from './design-skill.js'

type Design = typeof import('@cascivo/design')

/**
 * Load `@cascivo/design` from the caller's project.
 *
 * An optional peer resolved at call time, like `@cascivo/email`: a real dependency would put
 * it (and the question of its Playwright peer) into the download for `cascivo add button`.
 */
async function loadDesign(): Promise<Design> {
  try {
    return await import('@cascivo/design')
  } catch {
    throw new Error(
      'cascivo design needs @cascivo/design, which is not installed here.\n' +
        '  pnpm add -D @cascivo/design',
    )
  }
}

/** Read `--<key> N` as a positive integer; `undefined` when the flag is absent. */
function positiveInt(args: string[], key: string): number | undefined {
  const raw = flagValue(args, key)
  if (raw === undefined) {
    if (args.includes(`--${key}`)) throw new Error(`--${key} needs a number`)
    return undefined
  }
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`--${key} must be a positive whole number, got "${raw}"`)
  }
  return value
}

/** Read `--<key> <value>`; a flag given without a value is an error, not a silent default. */
function valued(args: string[], key: string, usage: string): string | undefined {
  const value = flagValue(args, key)
  if (value === undefined && args.some((a) => a === `--${key}` || a === `--${key}=`)) {
    throw new Error(`Usage: cascivo design ${usage}`)
  }
  return value
}

/** `init` flags that set one semantic colour of the direction. */
const COLOR_FLAGS = ['primary', 'accent', 'background', 'surface', 'text'] as const

const INIT_USAGE =
  'init [--theme <name>] [--force] [--accent <colour>] [--primary <colour>] ' +
  '[--background <colour>] [--surface <colour>] [--text <colour>] ' +
  '[--font-display <stack>] [--font-body <stack>] [--signature "<text>"] ' +
  '[--composition "<text>"]'

function required(value: string | undefined, usage: string): string {
  if (value === undefined) throw new Error(`Usage: cascivo design ${usage}`)
  return value
}

function print(value: unknown, json: boolean, text: (v: never) => string): void {
  console.log(json ? JSON.stringify(value, null, 2) : text(value as never))
}

export async function design(
  args: string[],
  load: () => Promise<Design> = loadDesign,
): Promise<void> {
  const [sub, ...rest] = args
  const json = rest.includes('--json')

  switch (sub) {
    case 'check': {
      const usage = 'check <url|path> [--json] [--max N] [--design <path>] [--storage-state <file>]'
      const target = required(positionalArgs(rest, ['max', 'design', 'storage-state'])[0], usage)
      const max = positiveInt(rest, 'max')
      // The project's own tokens count as on-scale: a named file must exist, the default
      // one is used only when it is there.
      const named = valued(rest, 'design', usage)
      const fallback = resolve(process.cwd(), 'DESIGN.md')
      const designMd = named ?? (existsSync(fallback) ? fallback : undefined)
      const storageState = valued(rest, 'storage-state', usage)
      const { check, formatCheck } = await load()
      const result = await check(target, {
        ...(designMd === undefined ? {} : { design: designMd }),
        ...(storageState === undefined ? {} : { storageState }),
      })
      // --json is the full report; --max only trims the text an agent reads.
      console.log(json ? JSON.stringify(result, null, 2) : formatCheck(result, max))
      if (result.findings.some((f) => f.level === 'error')) process.exitCode = 1
      break
    }
    case 'see': {
      const usage = 'see <url|path> [--width N] [--out file.png] [--storage-state <file>]'
      const url = required(positionalArgs(rest, ['width', 'out', 'storage-state'])[0], usage)
      const width = positiveInt(rest, 'width')
      const out = flagValue(rest, 'out')
      const storageState = valued(rest, 'storage-state', usage)
      const { see } = await load()
      const result = await see(url, {
        ...(width === undefined ? {} : { width }),
        ...(out === undefined ? {} : { out }),
        ...(storageState === undefined ? {} : { storageState }),
      })
      console.log(
        `screenshot ${result.path} (${result.image.width}×${result.image.height})\n${result.digest}`,
      )
      break
    }
    case 'plan': {
      const usage = 'plan "<brief>" [--format cv|view] [--json]'
      const brief = required(positionalArgs(rest, ['format'])[0], usage)
      const format = flagValue(rest, 'format')
      if (format !== undefined && format !== 'cv' && format !== 'view') {
        throw new Error(`--format must be cv or view, got "${format}"`)
      }
      const { plan } = await load()
      const result = plan(brief, format === undefined ? {} : { format })
      print(result, json, (r: typeof result) => r.output)
      break
    }
    case 'init': {
      const theme = valued(rest, 'theme', INIT_USAGE)
      const colors: Record<string, string> = {}
      for (const name of COLOR_FLAGS) {
        const value = valued(rest, name, INIT_USAGE)
        if (value !== undefined) colors[name] = value
      }
      const fontDisplay = valued(rest, 'font-display', INIT_USAGE)
      const fontBody = valued(rest, 'font-body', INIT_USAGE)
      const signature = valued(rest, 'signature', INIT_USAGE)
      const composition = valued(rest, 'composition', INIT_USAGE)
      const direction = {
        ...(Object.keys(colors).length === 0 ? {} : { colors }),
        ...(fontDisplay === undefined ? {} : { fontDisplay }),
        ...(fontBody === undefined ? {} : { fontBody }),
        ...(signature === undefined ? {} : { signature }),
        ...(composition === undefined ? {} : { composition }),
      }
      const { init } = await load()
      const result = await init({
        cwd: process.cwd(),
        force: rest.includes('--force'),
        ...(theme === undefined ? {} : { theme }),
        ...(Object.keys(direction).length === 0 ? {} : { direction }),
      })
      console.log(
        result.written
          ? `Wrote ${result.path} (${result.theme} theme)`
          : `Kept existing ${result.path}. Pass --force to replace it.`,
      )
      // The block that applies the direction; only for a file this run actually wrote.
      if (result.written && result.css) console.log(result.css)
      break
    }
    case 'theme': {
      const usage =
        'Usage: cascivo design theme --seed <hex> [--mode light|dark] [--name <name>]  (e.g. --seed "#0079bf")'
      const seed = flagValue(rest, 'seed')
      if (seed === undefined || !/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(seed)) {
        throw new Error(usage)
      }
      const mode = flagValue(rest, 'mode')
      if (mode !== undefined && mode !== 'light' && mode !== 'dark') {
        throw new Error(`--mode must be light or dark, got "${mode}"`)
      }
      const name = flagValue(rest, 'name')
      const { theme } = await load()
      const result = theme({
        seed,
        ...(mode === undefined ? {} : { mode }),
        ...(name === undefined ? {} : { name }),
      })
      console.log(result.css)
      break
    }
    case 'skill':
      // Offline and package-local: it must work before @cascivo/design is installed.
      await designSkill(rest)
      break
    default:
      throw new Error(
        `Unknown design subcommand: ${sub ?? '(none)'}. Use one of: check, see, plan, init, theme, skill.`,
      )
  }
}
