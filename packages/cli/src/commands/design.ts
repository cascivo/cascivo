/**
 * `cascivo design` — the command-line face of `@cascivo/design`.
 *
 * This file only parses arguments and prints: every decision about a page lives in the
 * package, so an agent calling the library and a person running the CLI get the same answer.
 */
import { flagValue, positionalArgs } from '../utils/args.js'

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
      const target = required(
        positionalArgs(rest, ['max'])[0],
        'check <url|path> [--json] [--max N]',
      )
      const max = positiveInt(rest, 'max')
      const { check } = await load()
      const result = await check(target, max === undefined ? {} : { max })
      print(result, json, (r: typeof result) =>
        r.findings.length === 0
          ? `No findings: ${r.target}`
          : r.findings
              .map(
                (f) =>
                  `[${f.level}] ${f.rule}: ${f.message}${f.selector ? `\n  ${f.selector}` : ''}`,
              )
              .join('\n'),
      )
      if (result.findings.some((f) => f.level === 'error')) process.exitCode = 1
      break
    }
    case 'see': {
      const url = required(positionalArgs(rest, ['width'])[0], 'see <url> [--width N]')
      const width = positiveInt(rest, 'width')
      const { see } = await load()
      const result = await see(url, width === undefined ? {} : { width })
      console.log(result.digest)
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
      const theme = flagValue(rest, 'theme')
      if (theme === undefined && rest.some((a) => a === '--theme' || a === '--theme=')) {
        throw new Error('Usage: cascivo design init [--theme <name>] [--force]')
      }
      const { init } = await load()
      const result = await init({
        cwd: process.cwd(),
        force: rest.includes('--force'),
        ...(theme === undefined ? {} : { theme }),
      })
      console.log(
        result.written
          ? `Wrote ${result.path} (${result.theme} theme)`
          : `Kept existing ${result.path}. Pass --force to replace it.`,
      )
      break
    }
    case 'theme': {
      const seed = flagValue(rest, 'seed')
      if (seed === undefined || !/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(seed)) {
        throw new Error('Usage: cascivo design theme --seed <hex>  (e.g. --seed "#0079bf")')
      }
      const { theme } = await load()
      console.log(theme(seed).css)
      break
    }
    default:
      throw new Error(
        `Unknown design subcommand: ${sub ?? '(none)'}. Use one of: check, see, plan, init, theme.`,
      )
  }
}
