/**
 * Grades builder branches. The hidden acceptance tests are read from the grader's own checkout
 * (which must be on BASE_BRANCH), never from the builder branch: a builder that edits
 * tasks-practice/ or tasks/ is reported as tampered and fails without being scored.
 */
import { execFile } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import type { scoreAttempt } from '../../eval/evaluate.ts'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  BASE_BRANCH,
  PROTECTED_PREFIXES,
  parseBranch,
  starterDir,
  type GradeArm,
  type GradeTask,
} from './grade-config.ts'

export type GradeStatus = 'pass' | 'fail-build' | 'fail-types' | 'fail-eval' | 'infra-error'

export interface GitResult {
  code: number
  stdout: string
  stderr: string
}
/** Injectable so tests need no git; the real one is `realGit`. */
export type GitRunner = (args: string[], cwd: string) => Promise<GitResult>

export interface ScoreContext {
  branch: string
  arm: GradeArm
  task: GradeTask
  n: number
  /** The starter dir of the checked-out builder branch. */
  dir: string
  /** Absolute path of the trusted EVAL.ts in the grader's checkout. */
  evalPath: string
}
export type Scorer = (ctx: ScoreContext) => Promise<GradeStatus>

export interface GradeResult {
  branch: string
  arm: GradeArm
  task: GradeTask
  n: number
  status: GradeStatus
  tampered: boolean
  detail: string | null
}

export const realGit: GitRunner = (args, cwd) =>
  new Promise((done) => {
    execFile('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err === null ? 0 : typeof err.code === 'number' ? err.code : 1
      done({ code, stdout, stderr })
    })
  })

export interface GradeDeps {
  git: GitRunner
  scorer: Scorer
  /** The grader's checkout, on BASE_BRANCH. */
  repo: string
  base?: string
  /** Where the temp worktrees go. */
  tmpRoot?: string
}

const lines = (s: string) => s.split('\n').filter((l) => l !== '')

/**
 * The grader must run from the trusted branch, with clean EVAL trees, or its EVAL files are not
 * trustworthy. Returns the base commit SHA so the report can record what graded the run.
 */
export async function assertOnBase(deps: GradeDeps): Promise<string> {
  const base = deps.base ?? BASE_BRANCH
  const head = await deps.git(['rev-parse', '--abbrev-ref', 'HEAD'], deps.repo)
  if (head.code !== 0 || head.stdout.trim() !== base)
    throw new Error(`grader checkout must be on ${base}, found "${head.stdout.trim()}"`)
  const dirty = await deps.git(
    ['status', '--porcelain', '--', ...PROTECTED_PREFIXES.map((p) => p.replace(/\/$/, ''))],
    deps.repo,
  )
  if (dirty.code !== 0 || dirty.stdout.trim() !== '')
    throw new Error(
      `uncommitted changes under tasks-practice/ or tasks/ make the EVAL files untrustworthy:\n${dirty.stdout.trim()}`,
    )
  const sha = await deps.git(['rev-parse', 'HEAD'], deps.repo)
  return sha.stdout.trim()
}

/** Git's message when the builder never pushed the branch; anything else is a grader fault. */
const NO_REMOTE_REF = /couldn't find remote ref/i

export async function gradeBranch(branch: string, deps: GradeDeps): Promise<GradeResult> {
  const { arm, task, n } = parseBranch(branch)
  const base = deps.base ?? BASE_BRANCH
  const res = (status: GradeStatus, detail: string | null, tampered = false): GradeResult => ({
    branch,
    arm,
    task,
    n,
    status,
    tampered,
    detail,
  })

  await assertOnBase(deps)
  const fetched = await deps.git(['fetch', 'origin', branch], deps.repo)
  if (fetched.code !== 0) {
    if (NO_REMOTE_REF.test(fetched.stderr)) return res('fail-build', 'no branch pushed')
    return res('infra-error', `git fetch failed: ${fetched.stderr.trim()}`)
  }
  const sha = (await deps.git(['rev-parse', 'FETCH_HEAD'], deps.repo)).stdout.trim()
  if (sha === '') return res('infra-error', 'FETCH_HEAD did not resolve')

  // Three-dot: only what the builder changed since it forked, not what the base gained since.
  // --no-renames: a rename out of a protected path must list both sides.
  const diff = await deps.git(
    ['diff', '--no-renames', '--name-only', `${base}...${sha}`],
    deps.repo,
  )
  if (diff.code !== 0) return res('infra-error', `git diff failed: ${diff.stderr.trim()}`)
  const scope = `${starterDir(arm, task)}/`
  const outOfScope = lines(diff.stdout).filter((f) => !f.startsWith(scope))
  if (outOfScope.length > 0)
    return res('fail-eval', `tampered: out-of-scope changes: ${outOfScope.join(', ')}`, true)
  // A symlink could point the grader's build at files outside the starter.
  const lsTree = await deps.git(['ls-tree', '-r', sha, '--', starterDir(arm, task)], deps.repo)
  if (lsTree.code !== 0) return res('infra-error', `git ls-tree failed: ${lsTree.stderr.trim()}`)
  const links = lines(lsTree.stdout)
    .filter((l) => l.startsWith('120000 '))
    .map((l) => l.slice(l.indexOf('\t') + 1))
  if (links.length > 0)
    return res('fail-eval', `tampered: symlink in starter: ${links.join(', ')}`, true)

  const root = mkdtempSync(join(deps.tmpRoot ?? tmpdir(), 'grade-'))
  const tree = join(root, 'tree')
  try {
    const wt = await deps.git(['worktree', 'add', '--detach', tree, sha], deps.repo)
    if (wt.code !== 0) return res('infra-error', `git worktree failed: ${wt.stderr.trim()}`)
    const dir = join(tree, starterDir(arm, task))
    if (!existsSync(dir)) return res('fail-build', `no app at ${starterDir(arm, task)}`)
    const evalPath = join(deps.repo, 'apps/bench/agent/tasks-practice', task, 'EVAL.ts')
    const status = await deps.scorer({ branch, arm, task, n, dir, evalPath })
    return res(status, null)
  } finally {
    await deps.git(['worktree', 'remove', '--force', tree], deps.repo)
    rmSync(root, { recursive: true, force: true })
  }
}

/** Sequential on purpose: scorers start servers and browsers on fixed resources. */
export async function gradeBranches(
  branches: readonly string[],
  deps: GradeDeps,
): Promise<GradeResult[]> {
  for (const b of branches) parseBranch(b) // fail on a typo before any network or build
  const out: GradeResult[] = []
  for (const b of branches) out.push(await gradeBranch(b, deps))
  return out
}

type SpawnEnv = NodeJS.ProcessEnv

const sh = (cmd: string, args: string[], cwd: string, timeoutMs: number, env?: SpawnEnv) =>
  new Promise<{ code: number | null; output: string }>((done) => {
    const c = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], ...(env ? { env } : {}) })
    let output = ''
    c.stdout.on('data', (d: Buffer) => (output += d.toString()))
    c.stderr.on('data', (d: Buffer) => (output += d.toString()))
    const t = setTimeout(() => c.kill('SIGKILL'), timeoutMs)
    c.on('close', (code) => {
      clearTimeout(t)
      done({ code, output })
    })
    c.on('error', (e) => done({ code: null, output: String(e) }))
  })

async function waitFor(url: string, ms: number): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try {
      await fetch(url)
      return true
    } catch {
      await new Promise((r) => setTimeout(r, 200))
    }
  }
  return false
}

/** Everything the scorer does to the outside world, injectable so tests need no npm or server. */
export interface ScorerIO {
  sh: typeof sh
  spawnServer: (cmd: string, args: string[], cwd: string, env: SpawnEnv) => { kill(): void }
  waitFor: (url: string, ms: number) => Promise<boolean>
  loadEval: (path: string) => Promise<unknown>
  score: (opts: Parameters<typeof scoreAttempt>[0]) => Promise<{ status: GradeStatus }>
}

const realIO: ScorerIO = {
  sh,
  spawnServer: (cmd, args, cwd, env) => spawn(cmd, args, { cwd, env, stdio: 'ignore' }),
  waitFor,
  loadEval: (path) => import(pathToFileURL(path).href) as Promise<unknown>,
  score: async (opts) => (await import('../../eval/evaluate.ts')).scoreAttempt(opts),
}

/**
 * Builder code is untrusted: it runs with only PATH, a throwaway HOME and (for servers) PORT,
 * never the grader's tokens. NODE_ENV is left unset.
 */
const minimalEnv = (home: string, port?: number): SpawnEnv => ({
  PATH: process.env['PATH'] ?? '',
  HOME: home,
  ...(port === undefined ? {} : { PORT: String(port) }),
})

/**
 * The scorer. UI tasks: copy the starter to a temp attempt dir, `npm install --ignore-scripts`
 * its package.json in a sibling dir (scoreAttempt re-links node_modules itself, so it must point
 * elsewhere), then reuse scoreAttempt (build, tsc, EVAL via playwright, axe).
 * Backend task: the starter (`baselines/lang/ts/`) is only `serve.ts` + `worker.ts` with no
 * package.json, so nothing is installed: run `node serve.ts` on a free port and run EVAL's default
 * export against it. No type check there.
 * Status mapping: faults in builder code (no package.json, failed install, server that never
 * listens, EVAL that throws or does not import) are fail-*; infra-error is only for grader faults.
 * TODO: not exercised end to end here (needs network, a browser and a built livo starter). The
 * livo starter may depend on workspace packages that `npm install` cannot resolve outside the
 * monorepo; if so, install with pnpm from the repo root instead.
 */
export interface ScorerOptions {
  /**
   * Names of grader env vars (e.g. `HTTPS_PROXY`, `NODE_EXTRA_CA_CERTS`) passed to `npm install`
   * only, for a sandbox whose registry access needs a proxy. Install runs with
   * `--ignore-scripts`, so no builder code sees them; the build, server and EVAL never do.
   */
  installEnv?: readonly string[]
}

export const makeScorer =
  (io: ScorerIO, opts: ScorerOptions = {}): Scorer =>
  async (ctx) => {
    const work = mkdtempSync(join(tmpdir(), 'grade-score-'))
    try {
      const app = join(work, 'attempt', 'app')
      const home = join(work, 'home')
      mkdirSync(home, { recursive: true })
      cpSync(ctx.dir, app, { recursive: true, filter: (s) => !s.includes('node_modules') })

      if (ctx.task === 'backend-notes-api') {
        const port = 20000 + Math.floor(Math.random() * 20000)
        const server = io.spawnServer('node', ['serve.ts'], app, minimalEnv(home, port))
        try {
          const base = `http://127.0.0.1:${port}`
          if (!(await io.waitFor(`${base}/notes`, 15_000))) return 'fail-build'
          let mod: unknown
          try {
            mod = await io.loadEval(ctx.evalPath)
          } catch {
            return 'fail-eval'
          }
          const fn =
            typeof mod === 'object' && mod !== null ? (mod as { default?: unknown }).default : null
          if (typeof fn !== 'function') return 'infra-error'
          try {
            await (fn as (baseUrl: string) => Promise<unknown>)(base)
            return 'pass'
          } catch {
            return 'fail-eval'
          }
        } finally {
          server.kill()
        }
      }

      if (!existsSync(join(app, 'package.json'))) return 'fail-build'
      const deps = join(work, 'deps')
      mkdirSync(deps, { recursive: true })
      cpSync(join(app, 'package.json'), join(deps, 'package.json'))
      const lock = join(app, 'package-lock.json')
      if (existsSync(lock)) cpSync(lock, join(deps, 'package-lock.json'))
      // `file:vendor/*.tgz` dependencies (the livo starter) resolve relative to package.json.
      const vendor = join(app, 'vendor')
      if (existsSync(vendor)) cpSync(vendor, join(deps, 'vendor'), { recursive: true })
      const inst = await io.sh(
        'npm',
        ['install', '--ignore-scripts', '--no-audit', '--no-fund'],
        deps,
        300_000,
        { ...pick(opts.installEnv ?? []), ...minimalEnv(home) },
      )
      if (inst.code !== 0) return 'fail-build'
      try {
        const rec = await io.score({
          attemptDir: join(work, 'attempt'),
          task: { id: ctx.task, prompt: '', evalPath: ctx.evalPath, fixturesDir: '' },
          arm: ctx.arm,
          model: 'sonnet',
          attempt: ctx.n,
          nodeModules: join(deps, 'node_modules'),
          usage: null,
          infra: false,
        })
        return rec.status
      } catch {
        return 'fail-build'
      }
    } catch {
      return 'infra-error'
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
  }

const pick = (names: readonly string[]): SpawnEnv =>
  Object.fromEntries(
    names.flatMap((n) => {
      const v = process.env[n]
      return v === undefined ? [] : [[n, v]]
    }),
  )

export const realScorer: Scorer = makeScorer(realIO)
export const scorerWith = (opts: ScorerOptions): Scorer => makeScorer(realIO, opts)

// This file sits six levels below the repo root (apps/bench/agent/src/bakeoff/sessions); one
// level short resolved to `apps/`, so every EVAL path missed and r1 first graded 0/24.
export const defaultRepo = (): string => resolve(import.meta.dirname, '../../../../../..')
