/**
 * Running the cascivo CLI for the tools that write into a project (add_to_project, add_template,
 * create_app, compose_app).
 *
 * - Pinned: `npx -y cascivo` resolved whatever was latest on npm, so the same server could write
 *   different files from one day to the next. The CLI is pinned to the version built with this
 *   server (postbuild writes it next to the bundle).
 * - Async with a timeout: a synchronous spawn blocked the whole server (every other tool call)
 *   until npm finished, and a hung install blocked it forever.
 */
import { spawn as nodeSpawn } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))

/** The child-process surface `runCli` uses, so tests can script one without spawning. */
export interface ChildLike {
  stdout: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null
  stderr: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null
  on(event: 'close', listener: (code: number | null) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  kill(signal?: NodeJS.Signals): boolean
}

export type SpawnFn = (
  command: string,
  args: readonly string[],
  options: { cwd?: string | undefined; env?: NodeJS.ProcessEnv | undefined },
) => ChildLike

let pinned: string | undefined

/** Read `{ "version": "x.y.z" }` from a JSON file, or undefined. */
function versionIn(file: string): string | undefined {
  if (!existsSync(file)) return undefined
  const raw: unknown = JSON.parse(readFileSync(file, 'utf8'))
  const version =
    typeof raw === 'object' && raw !== null ? (raw as { version?: unknown }).version : undefined
  return typeof version === 'string' && /^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)
    ? version
    : undefined
}

/**
 * `cascivo@<version>`: the CLI version bundled with the published server (`dist/cli-version.json`),
 * else the workspace's `packages/cli`. Bare `cascivo` only if neither can be read.
 */
export function cliPackage(): string {
  if (pinned !== undefined) return pinned
  const version =
    versionIn(join(HERE, 'cli-version.json')) ??
    versionIn(join(HERE, '..', '..', 'cli', 'package.json'))
  pinned = version ? `cascivo@${version}` : 'cascivo'
  return pinned
}

/** Why `cwd` cannot be used as a working directory, or undefined when it can. */
export function checkCwd(cwd: string): string | undefined {
  if (!isAbsolute(cwd)) return `cwd "${cwd}" must be an absolute path.`
  if (!existsSync(cwd)) return `cwd "${cwd}" does not exist.`
  if (!statSync(cwd).isDirectory()) return `cwd "${cwd}" is not a directory.`
  return undefined
}

export interface CliResult {
  ok: boolean
  stdout: string
  stderr: string
  /** Why the run failed: its stderr, the spawn error, or the timeout. */
  message?: string
}

export interface RunCliOptions {
  cwd?: string | undefined
  env?: NodeJS.ProcessEnv | undefined
  /** Kill the run after this long (default 5 minutes). */
  timeoutMs?: number | undefined
  spawn?: SpawnFn | undefined
}

export const CLI_TIMEOUT_MS = 5 * 60_000

/** Run `npx <args>` without blocking the server; never rejects. */
export function runCli(args: readonly string[], options: RunCliOptions = {}): Promise<CliResult> {
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnFn)
  const timeoutMs = options.timeoutMs ?? CLI_TIMEOUT_MS
  // `-y cascivo@x add …`: the subcommand, for messages.
  const command = `cascivo ${args[2] ?? ''}`.trim()
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let settled = false
    const finish = (result: CliResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    let child: ChildLike
    try {
      child = spawn('npx', args, { cwd: options.cwd, env: options.env })
    } catch (e) {
      resolve({ ok: false, stdout, stderr, message: e instanceof Error ? e.message : String(e) })
      return
    }
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGTERM')
    }, timeoutMs)
    child.stdout?.on('data', (chunk) => (stdout += String(chunk)))
    child.stderr?.on('data', (chunk) => (stderr += String(chunk)))
    child.on('error', (e) => finish({ ok: false, stdout, stderr, message: e.message }))
    child.on('close', (code) => {
      if (timedOut) {
        const message = `${command} timed out after ${timeoutMs / 1000} s and was stopped.${stderr.trim() ? `\n${stderr.trim()}` : ''}`
        finish({ ok: false, stdout, stderr, message })
      } else if (code === 0) {
        finish({ ok: true, stdout, stderr })
      } else {
        finish({
          ok: false,
          stdout,
          stderr,
          message: stderr.trim() || `${command} exited with ${code}.`,
        })
      }
    })
  })
}
