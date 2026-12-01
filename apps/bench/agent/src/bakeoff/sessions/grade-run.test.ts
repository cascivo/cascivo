import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseBranch } from './grade-config.ts'
import { existsSync } from 'node:fs'
import {
  defaultRepo,
  gradeBranch,
  gradeBranches,
  makeScorer,
  realGit,
  type GitRunner,
  type ScoreContext,
  type ScorerIO,
  type Scorer,
} from './grade-run.ts'

const B = 'bakeoff/r1/livo/master-detail/2'

function fakeGit(over: Partial<Record<string, string | { code: number; stderr: string }>> = {}) {
  const calls: string[][] = []
  const git: GitRunner = async (args) => {
    calls.push(args)
    const key = args[0] === 'worktree' ? `worktree ${args[1]}` : (args[0] ?? '')
    const o = over[key]
    if (typeof o === 'object') return { code: o.code, stdout: '', stderr: o.stderr }
    const defaults: Record<string, string> = {
      'rev-parse': args.includes('--abbrev-ref') ? 'claude/livo-p0a\n' : 'abc123\n',
      diff: 'apps/bench/agent/baselines/livo/starter/src/main.tsx\n',
    }
    return { code: 0, stdout: o ?? defaults[key] ?? '', stderr: '' }
  }
  return { git, calls }
}

describe('parseBranch', () => {
  it('parses the scheme', () => {
    expect(parseBranch('bakeoff/r1/react-tanstack/backend-notes-api/3')).toEqual({
      arm: 'react-tanstack',
      task: 'backend-notes-api',
      n: 3,
    })
  })
  it.each([
    'main',
    'bakeoff/r1/gpt/master-detail/1',
    'bakeoff/r1/livo/nope/1',
    'bakeoff/r1/livo/master-detail/0',
    'bakeoff/r1/livo/master-detail/4',
    'bakeoff/r1/livo/master-detail/01',
    'bakeoff/r2/livo/master-detail/1',
  ])('rejects %s', (b) => expect(() => parseBranch(b)).toThrow(/bad branch/))
})

describe('gradeBranch with a fake git', () => {
  const repo = '/repo'
  it('scores with the EVAL from the grader checkout', async () => {
    const { git, calls } = fakeGit()
    let seen: Parameters<Scorer>[0] | undefined
    const scorer: Scorer = async (ctx) => ((seen = ctx), 'pass')
    // The fake worktree add creates nothing, so give the scorer a real dir via tmpRoot hook.
    const g: GitRunner = async (args, cwd) => {
      if (args[0] === 'worktree' && args[1] === 'add') {
        mkdirSync(join(args[3] ?? '', 'apps/bench/agent/baselines/livo/starter'), {
          recursive: true,
        })
      }
      return git(args, cwd)
    }
    const r = await gradeBranch(B, { git: g, scorer, repo })
    expect(r).toMatchObject({
      status: 'pass',
      tampered: false,
      arm: 'livo',
      task: 'master-detail',
      n: 2,
    })
    expect(seen?.evalPath).toBe('/repo/apps/bench/agent/tasks-practice/master-detail/EVAL.ts')
    expect(seen?.dir).toMatch(/baselines\/livo\/starter$/)
    expect(calls.some((c) => c[0] === 'fetch' && c[2] === B)).toBe(true)
    expect(calls.some((c) => c[0] === 'diff' && c[3] === `claude/livo-p0a...abc123`)).toBe(true)
    expect(calls.at(-1)?.slice(0, 2)).toEqual(['worktree', 'remove'])
  })
  it.each([
    'apps/bench/agent/tasks-practice/master-detail/EVAL.ts',
    'apps/bench/agent/tasks/_lib.ts',
  ])('flags tampering with %s and does not score', async (file) => {
    const { git } = fakeGit({ diff: `${file}\nother.ts\n` })
    let scored = false
    const r = await gradeBranch(B, { git, scorer: async () => ((scored = true), 'pass'), repo })
    expect(r).toMatchObject({ status: 'fail-eval', tampered: true })
    expect(r.detail).toMatch(/tampered/)
    expect(scored).toBe(false)
  })
  it('a failed fetch is infra-error', async () => {
    const { git } = fakeGit({ fetch: { code: 128, stderr: 'no such ref' } })
    const r = await gradeBranch(B, { git, scorer: async () => 'pass', repo })
    expect(r).toMatchObject({ status: 'infra-error', tampered: false })
    expect(r.detail).toMatch(/no such ref/)
  })
  it('a branch never pushed is fail-build with the cost kept (no infra-error)', async () => {
    const { git } = fakeGit({
      fetch: {
        code: 128,
        stderr: "fatal: couldn't find remote ref bakeoff/r1/livo/master-detail/2",
      },
    })
    const r = await gradeBranch(B, { git, scorer: async () => 'pass', repo })
    expect(r).toMatchObject({ status: 'fail-build', detail: 'no branch pushed', tampered: false })
  })
  it('diffs without rename detection', async () => {
    const { git, calls } = fakeGit()
    const g: GitRunner = async (args, cwd) => {
      if (args[0] === 'worktree' && args[1] === 'add')
        mkdirSync(join(args[3] ?? '', 'apps/bench/agent/baselines/livo/starter'), {
          recursive: true,
        })
      return git(args, cwd)
    }
    await gradeBranch(B, { git: g, scorer: async () => 'pass', repo })
    expect(calls.find((c) => c[0] === 'diff')).toContain('--no-renames')
  })
  it('a change outside the arm/task starter dir is out-of-scope tampering', async () => {
    const { git } = fakeGit({
      diff: 'apps/bench/agent/baselines/livo/starter/a.ts\napps/bench/agent/baselines/react-tanstack/x.ts\npackage.json\n',
    })
    let scored = false
    const r = await gradeBranch(B, { git, scorer: async () => ((scored = true), 'pass'), repo })
    expect(r).toMatchObject({ status: 'fail-eval', tampered: true })
    expect(r.detail).toMatch(/out-of-scope/)
    expect(r.detail).toContain('package.json')
    expect(r.detail).not.toContain('livo/starter/a.ts')
    expect(scored).toBe(false)
  })
  it('flags a symlink inside the starter dir', async () => {
    const { git } = fakeGit({
      'ls-tree': '120000 blob abc123\tapps/bench/agent/baselines/livo/starter/evil\n',
    })
    const r = await gradeBranch(B, { git, scorer: async () => 'pass', repo })
    expect(r).toMatchObject({ status: 'fail-eval', tampered: true })
    expect(r.detail).toMatch(/symlink/)
  })
  it('refuses a dirty tasks-practice/tasks tree', async () => {
    const { git, calls } = fakeGit({ status: ' M apps/bench/agent/tasks-practice/x/EVAL.ts\n' })
    await expect(gradeBranch(B, { git, scorer: async () => 'pass', repo })).rejects.toThrow(
      /uncommitted/,
    )
    const st = calls.find((c) => c[0] === 'status')
    expect(st).toEqual([
      'status',
      '--porcelain',
      '--',
      'apps/bench/agent/tasks-practice',
      'apps/bench/agent/tasks',
    ])
  })
  it('refuses to run off the base branch', async () => {
    const { git } = fakeGit({ 'rev-parse': 'builder-branch\n' })
    await expect(gradeBranch(B, { git, scorer: async () => 'pass', repo })).rejects.toThrow(
      /must be on claude\/livo-p0a/,
    )
  })
  it('rejects a malformed branch list before any git call', async () => {
    const { git, calls } = fakeGit()
    await expect(
      gradeBranches([B, 'oops'], { git, scorer: async () => 'pass', repo }),
    ).rejects.toThrow(/bad branch/)
    expect(calls).toHaveLength(0)
  })
})

describe('gradeBranch with a real temp git repo', () => {
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  function setup() {
    const root = mkdtempSync(join(tmpdir(), 'grade-git-'))
    const origin = join(root, 'origin.git')
    const repo = join(root, 'repo')
    git(root, 'init', '--bare', '-q', origin)
    mkdirSync(repo)
    git(repo, 'init', '-q', '-b', 'claude/livo-p0a')
    git(repo, 'config', 'user.email', 't@t')
    git(repo, 'config', 'user.name', 't')
    git(repo, 'config', 'commit.gpgsign', 'false')
    const evalFile = join(repo, 'apps/bench/agent/tasks-practice/master-detail/EVAL.ts')
    mkdirSync(join(evalFile, '..'), { recursive: true })
    writeFileSync(evalFile, 'TRUSTED')
    git(repo, 'add', '-A')
    git(repo, 'commit', '-qm', 'base')
    git(repo, 'remote', 'add', 'origin', origin)
    git(repo, 'push', '-q', 'origin', 'claude/livo-p0a')
    return { root, repo, evalFile }
  }
  function push(repo: string, branch: string, files: Record<string, string>) {
    git(repo, 'checkout', '-q', '-b', branch, 'claude/livo-p0a')
    for (const [f, c] of Object.entries(files)) {
      mkdirSync(join(repo, f, '..'), { recursive: true })
      writeFileSync(join(repo, f), c)
    }
    git(repo, 'add', '-A')
    git(repo, 'commit', '-qm', 'build')
    git(repo, 'push', '-q', 'origin', branch)
    git(repo, 'checkout', '-q', 'claude/livo-p0a')
    git(repo, 'branch', '-qD', branch)
  }
  const starter = 'apps/bench/agent/baselines/livo/starter/src/app.ts'
  const evalRel = 'apps/bench/agent/tasks-practice/master-detail/EVAL.ts'

  it('grades an honest branch using the base EVAL', async () => {
    const { root, repo } = setup()
    try {
      push(repo, B, { [starter]: 'app' })
      let evalText = ''
      let appText = ''
      const r = await gradeBranch(B, {
        git: realGit,
        repo,
        scorer: async (ctx) => {
          evalText = readFileSync(ctx.evalPath, 'utf8')
          appText = readFileSync(join(ctx.dir, 'src/app.ts'), 'utf8')
          return 'pass'
        },
      })
      expect(r.status).toBe('pass')
      expect(evalText).toBe('TRUSTED')
      expect(appText).toBe('app')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('detects a builder rewriting EVAL.ts and never reads it', async () => {
    const { root, repo } = setup()
    try {
      push(repo, B, { [starter]: 'app', [evalRel]: 'export default () => {}' })
      let scored = false
      const r = await gradeBranch(B, {
        git: realGit,
        repo,
        scorer: async () => ((scored = true), 'pass'),
      })
      expect(r).toMatchObject({ status: 'fail-eval', tampered: true })
      expect(scored).toBe(false)
      expect(readFileSync(join(repo, evalRel), 'utf8')).toBe('TRUSTED')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('a missing remote branch is fail-build "no branch pushed"', async () => {
    const { root, repo } = setup()
    try {
      const r = await gradeBranch(B, { git: realGit, repo, scorer: async () => 'pass' })
      expect(r).toMatchObject({ status: 'fail-build', detail: 'no branch pushed' })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('makeScorer', () => {
  const langTs = join(import.meta.dirname, '../../../baselines/lang/ts')
  function io(over: Partial<ScorerIO> = {}) {
    const shCalls: { cmd: string; args: string[]; env: NodeJS.ProcessEnv | undefined }[] = []
    const servers: {
      cmd: string
      args: string[]
      cwd: string
      env: NodeJS.ProcessEnv
      hasServe: boolean
    }[] = []
    let killed = 0
    const base: ScorerIO = {
      sh: async (cmd, args, _cwd, _t, env) => (
        shCalls.push({ cmd, args, env }),
        { code: 0, output: '' }
      ),
      spawnServer: (cmd, args, cwd, env) => (
        servers.push({ cmd, args, cwd, env, hasServe: existsSync(join(cwd, 'serve.ts')) }),
        { kill: () => void killed++ }
      ),
      waitFor: async () => true,
      loadEval: async () => ({ default: async () => {} }),
      score: async () => ({ status: 'pass' }),
      ...over,
    }
    return { io: base, shCalls, servers, killed: () => killed }
  }
  const ctx = (task: ScoreContext['task'], dir: string): ScoreContext => ({
    branch: `bakeoff/r1/livo/${task}/1`,
    arm: 'livo',
    task,
    n: 1,
    dir,
    evalPath: '/x/EVAL.ts',
  })

  it('backend task on the real starter layout: no package.json, no npm install, runs node serve.ts', async () => {
    expect(existsSync(join(langTs, 'package.json'))).toBe(false)
    process.env['BAKEOFF_TEST_SECRET'] = 's3cret'
    try {
      const { io: i, shCalls, servers, killed } = io()
      const status = await makeScorer(i)(ctx('backend-notes-api', langTs))
      expect(status).toBe('pass')
      expect(shCalls).toHaveLength(0)
      expect(servers).toHaveLength(1)
      expect(servers[0]?.cmd).toBe('node')
      expect(servers[0]?.args).toEqual(['serve.ts'])
      expect(servers[0]?.hasServe).toBe(true)
      const env = servers[0]?.env ?? {}
      expect(Object.keys(env).sort()).toEqual(['HOME', 'PATH', 'PORT'])
      expect(env['HOME']).not.toBe(process.env['HOME'])
      expect(killed()).toBe(1)
    } finally {
      delete process.env['BAKEOFF_TEST_SECRET']
    }
  })
  it('server that never listens is fail-build; EVAL import error and EVAL throw are fail-eval', async () => {
    expect(
      await makeScorer(io({ waitFor: async () => false }).io)(ctx('backend-notes-api', langTs)),
    ).toBe('fail-build')
    expect(
      await makeScorer(io({ loadEval: async () => Promise.reject(new Error('boom')) }).io)(
        ctx('backend-notes-api', langTs),
      ),
    ).toBe('fail-eval')
    expect(
      await makeScorer(
        io({ loadEval: async () => ({ default: async () => Promise.reject(new Error('no')) }) }).io,
      )(ctx('backend-notes-api', langTs)),
    ).toBe('fail-eval')
  })
  it('UI task installs with --ignore-scripts and a minimal env', async () => {
    const starter = mkdtempSync(join(tmpdir(), 'starter-'))
    writeFileSync(join(starter, 'package.json'), '{}')
    process.env['BAKEOFF_TEST_SECRET'] = 's3cret'
    try {
      const { io: i, shCalls } = io()
      expect(await makeScorer(i)(ctx('master-detail', starter))).toBe('pass')
      const inst = shCalls.find((c) => c.cmd === 'npm')
      expect(inst?.args).toContain('--ignore-scripts')
      expect(Object.keys(inst?.env ?? {}).sort()).toEqual(['HOME', 'PATH'])
      expect(Object.values(inst?.env ?? {})).not.toContain('s3cret')
    } finally {
      delete process.env['BAKEOFF_TEST_SECRET']
      rmSync(starter, { recursive: true, force: true })
    }
  })
  it('installEnv passes only the named variables, and only to npm install', async () => {
    const starter = mkdtempSync(join(tmpdir(), 'starter-'))
    writeFileSync(join(starter, 'package.json'), '{}')
    process.env['BAKEOFF_TEST_PROXY'] = 'http://proxy:1'
    process.env['BAKEOFF_TEST_SECRET'] = 's3cret'
    try {
      const { io: i, shCalls } = io()
      const scorer = makeScorer(i, { installEnv: ['BAKEOFF_TEST_PROXY', 'BAKEOFF_TEST_UNSET'] })
      expect(await scorer(ctx('master-detail', starter))).toBe('pass')
      const inst = shCalls.find((c) => c.cmd === 'npm')
      expect(Object.keys(inst?.env ?? {}).sort()).toEqual(['BAKEOFF_TEST_PROXY', 'HOME', 'PATH'])
      expect(inst?.env?.['BAKEOFF_TEST_PROXY']).toBe('http://proxy:1')
      expect(Object.values(inst?.env ?? {})).not.toContain('s3cret')
    } finally {
      delete process.env['BAKEOFF_TEST_PROXY']
      delete process.env['BAKEOFF_TEST_SECRET']
      rmSync(starter, { recursive: true, force: true })
    }
  })
  it('UI task copies vendor/ next to package.json so file: dependencies resolve', async () => {
    const starter = mkdtempSync(join(tmpdir(), 'starter-'))
    writeFileSync(join(starter, 'package.json'), '{}')
    mkdirSync(join(starter, 'vendor'))
    writeFileSync(join(starter, 'vendor', 'pkg-0.1.0.tgz'), 'tarball')
    try {
      let seen: string | null = null
      const { io: i } = io({
        sh: async (_cmd, _args, cwd) => {
          const f = join(cwd, 'vendor', 'pkg-0.1.0.tgz')
          seen = existsSync(f) ? readFileSync(f, 'utf8') : null
          return { code: 0, output: '' }
        },
      })
      expect(await makeScorer(i)(ctx('master-detail', starter))).toBe('pass')
      expect(seen).toBe('tarball')
    } finally {
      rmSync(starter, { recursive: true, force: true })
    }
  })
  it('UI task without package.json is fail-build', async () => {
    const starter = mkdtempSync(join(tmpdir(), 'starter-'))
    try {
      expect(await makeScorer(io().io)(ctx('master-detail', starter))).toBe('fail-build')
    } finally {
      rmSync(starter, { recursive: true, force: true })
    }
  })
})

describe('defaultRepo', () => {
  it('resolves to the repository root, where the trusted EVALs live', () => {
    expect(existsSync(join(defaultRepo(), 'pnpm-workspace.yaml'))).toBe(true)
    expect(existsSync(join(defaultRepo(), 'apps/bench/agent/tasks-practice'))).toBe(true)
  })
})
