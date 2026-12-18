/**
 * Gate parity: `scripts/gates.mjs` is the one gate list, and `ci.yml` must agree with it.
 *
 * ## Why
 *
 * `ready`, `ready:ci` and `ci.yml` were three hand-kept lists. They drifted: `ready:ci` lacked
 * 15 of `ready`'s gates, CI ran a dozen gates neither script knew about, and nothing noticed
 * (sprint 2026-12 finding D6). Now both scripts are the manifest, and this test holds CI to it:
 *
 * - every manifest gate marked `inCi` has a `run:` step in the named ci.yml job, and
 * - every `pnpm`/`node` command a ci.yml step runs is a manifest gate or in `CI_ONLY` below,
 *   with a reason.
 *
 * It also pins the runner's scheduling invariants (regen and `vp check --fix` first and alone,
 * the build a barrier, writers never concurrent) and the failure exit code.
 */
import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { GATES, planWaves, selectGates } from '../gates.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const CI_YML = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as unknown

/** CI commands that are not gates, and why. Keep this short: a gate belongs in the manifest. */
const CI_ONLY: Record<string, string> = {
  'pnpm install --frozen-lockfile': 'setup, not a gate',

  'pnpm --filter @cascivo/site exec playwright install chromium --with-deps':
    'setup for the browser gates',
  'pnpm --filter @cascivo/example-preact-11 exec playwright install chromium --with-deps':
    'setup for the Preact 11 CSP check',
  'pnpm --filter @cascivo/example-preact-11 test:csp':
    'Playwright strict-CSP run of the Preact 11 example (needs Chromium, so not a local gate)',
  'EVAL_SLOW=1 pnpm exec vp run bench-agent#test':
    'eval harness (EVAL_SLOW): CI-only, needs the 24 canary apps',
  'pnpm --filter bench-agent eval dry --tasks admin-console':
    'eval harness CLI smoke test, CI-only',
}

interface CiCommand {
  job: string
  cmd: string
}

/**
 * Every shell line of every `run:` step, with its job. A YAML subset is enough: ci.yml keeps
 * jobs at two-space indent and `run:` as a scalar or a `|` block.
 */
function ciCommands(yml: string): CiCommand[] {
  const out: CiCommand[] = []
  const lines = yml.split('\n')
  let inJobs = false
  let job = ''
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (/^jobs:\s*$/.test(line)) inJobs = true
    else if (/^\S/.test(line)) inJobs = false
    const jobMatch = inJobs ? /^ {2}([\w-]+):\s*$/.exec(line) : null
    if (jobMatch?.[1] !== undefined) job = jobMatch[1]
    const run = /^(\s*)(?:- )?run:\s*(.*)$/.exec(line)
    if (run === null || job === '') continue
    const indent = (run[1] ?? '').length
    const value = (run[2] ?? '').trim()
    if (value !== '|' && value !== '>') {
      out.push({ job, cmd: value })
      continue
    }
    while (i + 1 < lines.length) {
      const body = lines[i + 1] ?? ''
      if (body.trim() !== '' && body.search(/\S/) <= indent) break
      i++
      if (body.trim() !== '') out.push({ job, cmd: body.trim() })
    }
  }
  return out
}

/** One spelling per command: no `pnpm exec`/`pnpm run`, no leading `VAR=value`, single spaces. */
function normalize(cmd: string): string {
  return cmd
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^(?:[A-Z_][A-Z0-9_]*=\S*\s+)+/, '')
    .replace(/^pnpm exec /, '')
    .replace(/^pnpm run (?!-)/, 'pnpm ')
}

/** The commands a ci.yml step runs that the parity rules apply to. */
const isGateLike = (cmd: string): boolean => /^(?:pnpm|node|vp) /.test(cmd)

const ci = ciCommands(CI_YML).map((c) => ({ ...c, cmd: normalize(c.cmd) }))
const jobsOf = (g: (typeof GATES)[number]): string[] =>
  g.ciJob === undefined ? [] : Array.isArray(g.ciJob) ? g.ciJob : [g.ciJob]
const spellings = (g: (typeof GATES)[number]): string[] =>
  [g.cmd, ...(g.ciCmds ?? [])].map(normalize)

function scripts(): Record<string, unknown> {
  assert.ok(typeof PKG === 'object' && PKG !== null && 'scripts' in PKG)
  const s = PKG.scripts
  assert.ok(typeof s === 'object' && s !== null)
  return s as Record<string, unknown>
}

describe('gate manifest', () => {
  it('has unique ids and complete flags', () => {
    const ids = GATES.map((g) => g.id)
    assert.deepEqual(ids, [...new Set(ids)], 'duplicate gate id')
    for (const g of GATES) {
      if (g.inCi) assert.ok(jobsOf(g).length > 0, `${g.id}: inCi needs a ciJob`)
      else assert.equal(g.ciJob, undefined, `${g.id}: ciJob without inCi`)
      if (!g.serial) assert.ok(g.readOnly, `${g.id}: a concurrent gate must be read-only`)
    }
  })

  it('names only root scripts that exist', () => {
    const s = scripts()
    for (const g of GATES) {
      for (const cmd of [g.cmd, g.cmdCi].filter((c): c is string => c !== undefined)) {
        const m = /^pnpm (?!--|exec |run )(\S+)/.exec(cmd)
        if (m?.[1] !== undefined) assert.ok(m[1] in s, `${g.id}: no root script "${m[1]}"`)
      }
    }
  })

  it('is what ready, ready:ci and ready:serial run', () => {
    const s = scripts()
    assert.equal(s['ready'], 'node scripts/ready.mjs')
    assert.equal(s['ready:ci'], 'node scripts/ready.mjs --ci')
    assert.equal(s['ready:serial'], 'node scripts/ready.mjs --serial')
  })
})

describe('ci.yml parity', () => {
  it('every inCi gate has a run step in its job', () => {
    const missing: string[] = []
    for (const g of GATES.filter((x) => x.inCi)) {
      const forms = spellings(g)
      for (const job of jobsOf(g)) {
        if (!ci.some((c) => c.job === job && forms.includes(c.cmd)))
          missing.push(`${g.id} (job ${job})`)
      }
    }
    assert.deepEqual(missing, [], 'gates marked inCi with no matching ci.yml step')
  })

  it('every gate-like ci.yml command is a manifest gate or a listed CI-only step', () => {
    const known = new Map<string, (typeof GATES)[number]>()
    for (const g of GATES) for (const f of spellings(g)) known.set(f, g)
    const allow = new Set(Object.keys(CI_ONLY).map(normalize))
    const stray: string[] = []
    for (const c of ci.filter((x) => isGateLike(x.cmd))) {
      const g = known.get(c.cmd)
      if (g === undefined) {
        if (!allow.has(c.cmd)) stray.push(`${c.job}: ${c.cmd}`)
      } else if (!g.inCi) stray.push(`${c.job}: ${c.cmd} (gate ${g.id} says inCi: false)`)
    }
    assert.deepEqual(stray, [], 'ci.yml runs commands the manifest does not know about')
  })

  it('the CI-only allowlist has no stale entries', () => {
    const cmds = new Set(ci.map((c) => c.cmd))
    for (const cmd of Object.keys(CI_ONLY))
      assert.ok(cmds.has(normalize(cmd)), `stale CI_ONLY entry: ${cmd}`)
  })
})

describe('scheduling', () => {
  const waves = planWaves(selectGates(GATES))
  const ciWaves = planWaves(selectGates(GATES, { ci: true }))
  const ids = (w: { gates: { id: string }[] }) => w.gates.map((g) => g.id)

  it('runs regen, then vp check --fix, first and alone', () => {
    assert.deepEqual(waves.slice(0, 2).map(ids), [['regen'], ['vp-check-fix']])
    assert.deepEqual(ciWaves.slice(0, 3).map(ids), [['clean'], ['regen'], ['vp-check-fix']])
    assert.ok(waves.slice(0, 2).every((w) => !w.concurrent))
  })

  it('keeps the build, the writers and the verify phase serial', () => {
    for (const id of [
      'build',
      'shims:check',
      'dynamic:check',
      'dynamic:check:starter',
      'check',
      'test',
    ]) {
      const w = waves.find((x) => ids(x).includes(id))
      assert.ok(w !== undefined && !w.concurrent && w.gates.length === 1, `${id} must run alone`)
    }
    assert.deepEqual(waves.slice(-3).map(ids), [['check'], ['test'], ['compiler:check']])
  })

  it('never puts a gate in a wave with one from another phase', () => {
    for (const w of waves)
      assert.equal(new Set(w.gates.map((g) => g.phase)).size, 1, ids(w).join(', '))
  })

  it('builds cold and one package at a time under ready:ci', () => {
    const build = selectGates(GATES, { ci: true }).find((g) => g.id === 'build')
    assert.equal(build?.cmd, 'vp run -r --concurrency-limit 1 build')
    assert.equal(selectGates(GATES).find((g) => g.id === 'build')?.cmd, 'vp run -r build')
  })

  it('--serial makes every wave one gate', () => {
    assert.ok(planWaves(selectGates(GATES), { serial: true }).every((w) => w.gates.length === 1))
  })
})

describe('runner', () => {
  const ready = (args: string[], env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [join(ROOT, 'scripts/ready.mjs'), ...args], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, ...env },
    })

  it('lists the plan without running anything', () => {
    const r = ready(['--list'])
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /regen/)
    assert.match(r.stdout, /concurrent/)
  })

  it('exits 1 on a failing gate, prints its output and starts nothing after it', () => {
    const r = ready([], { CASCIVO_READY_INJECT_FAIL: 'regen' })
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stdout, /FAIL {2}regen/)
    assert.match(r.stdout, /injected failure/)
    assert.match(r.stdout, /build\s+skip/)
  })

  it('rejects an injected id the mode does not run', () => {
    assert.equal(ready([], { CASCIVO_READY_INJECT_FAIL: 'no-such-gate' }).status, 2)
  })
})
