#!/usr/bin/env node
/**
 * Runs the gate manifest (`scripts/gates.mjs`): `pnpm ready`, `pnpm ready:ci`, `pnpm ready:serial`.
 *
 *   node scripts/ready.mjs [--ci] [--serial] [--concurrency N] [--list]
 *
 * --ci           the ready:ci gate set: `pnpm clean` first, then a cold one-at-a-time build.
 * --serial       one gate at a time (the old `&&` chain), e.g. to compare wall time.
 * --concurrency  the most gates a concurrent wave runs at once (default min(CPUs, 4)).
 * --list         print the plan and exit.
 *
 * Each gate's output is buffered and printed, in manifest order, only when it fails, so
 * concurrent gates never interleave. After a failure, gates already running finish, no new
 * gate starts, and the run exits 1 like the `&&` chain it replaces.
 *
 * Test seam: CASCIVO_READY_INJECT_FAIL=<id>[,<id>] replaces those gates' commands with one
 * that exits 1 (`scripts/checks/gates-parity.test.ts` uses it).
 */
import { spawn } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GATES, planWaves, selectGates } from './gates.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const INJECTED_FAIL = `node -e "console.error('injected failure (CASCIVO_READY_INJECT_FAIL)'); process.exit(1)"`

/** @param {string[]} argv */
function parseArgs(argv) {
  const opts = {
    ci: false,
    serial: false,
    list: false,
    concurrency: Math.min(availableParallelism(), 4),
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--ci') opts.ci = true
    else if (a === '--serial') opts.serial = true
    else if (a === '--list') opts.list = true
    else if (a === '--concurrency' || a.startsWith('--concurrency=')) {
      const raw = a.includes('=') ? a.slice(a.indexOf('=') + 1) : argv[++i]
      const n = Number(raw)
      if (!Number.isInteger(n) || n < 1)
        throw new Error(`--concurrency needs a positive integer, got ${raw}`)
      opts.concurrency = n
    } else throw new Error(`unknown argument: ${a}`)
  }
  return opts
}

/** @param {number} ms */
const fmt = (ms) => `${(ms / 1000).toFixed(1)}s`

/** @type {Set<import('node:child_process').ChildProcess>} */
const running = new Set()
let interrupted = false

/** Kills a child's whole process group: `shell: true` puts pnpm/vp/node under a `sh`. */
function kill(child) {
  try {
    if (child.pid !== undefined && process.platform !== 'win32') process.kill(-child.pid, 'SIGTERM')
    else child.kill('SIGTERM')
  } catch {
    // Already gone.
  }
}

/**
 * @param {import('./gates.mjs').Gate} gate
 * @returns {Promise<{ ok: boolean, ms: number, output: string }>}
 */
function runGate(gate) {
  const start = performance.now()
  return new Promise((done) => {
    /** @type {Buffer[]} */
    const chunks = []
    const child = spawn(gate.cmd, {
      cwd: ROOT,
      shell: true,
      // Own process group, so an interrupt can take down the gate's whole tree.
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        FORCE_COLOR: '0',
        // `node scripts/ready.mjs` outside pnpm still finds `vp` and friends.
        PATH: `${join(ROOT, 'node_modules/.bin')}${delimiter}${process.env.PATH ?? ''}`,
      },
    })
    running.add(child)
    child.stdout.on('data', (c) => chunks.push(c))
    child.stderr.on('data', (c) => chunks.push(c))
    let settled = false
    const finish = (ok, extra = '') => {
      if (settled) return
      settled = true
      running.delete(child)
      done({
        ok,
        ms: performance.now() - start,
        output: Buffer.concat(chunks).toString('utf8') + extra,
      })
    }
    child.on('error', (err) => finish(false, `\n${String(err)}\n`))
    child.on('close', (code, signal) =>
      finish(code === 0, signal ? `\n(killed by ${signal})\n` : ''),
    )
  })
}

/**
 * @typedef {{ gate: import('./gates.mjs').Gate, status: 'pass' | 'fail' | 'skip', ms: number }} Result
 */

/**
 * Runs one wave with at most `limit` gates at a time, printing results in manifest order.
 * @param {import('./gates.mjs').Wave} wave
 * @param {number} limit
 * @param {{ failed: boolean }} state
 * @param {Result[]} results
 */
async function runWave(wave, limit, state, results) {
  const { gates } = wave
  /** @type {({ ok: boolean, ms: number, output: string } | undefined)[]} */
  const outcomes = Array.from({ length: gates.length }, () => undefined)
  let next = 0
  let printed = 0

  const flush = () => {
    while (printed < gates.length && outcomes[printed] !== undefined) {
      const gate = gates[printed]
      const o = outcomes[printed]
      if (gate !== undefined && o !== undefined) {
        results.push({ gate, status: o.ok ? 'pass' : 'fail', ms: o.ms })
        if (o.ok) console.log(`  ok    ${gate.id} (${fmt(o.ms)})`)
        else {
          console.log(`  FAIL  ${gate.id} (${fmt(o.ms)})  $ ${gate.cmd}`)
          console.log(
            `\n────── ${gate.id} output ──────\n${o.output.trimEnd()}\n────── end ${gate.id} ──────\n`,
          )
        }
      }
      printed++
    }
  }

  if (wave.concurrent && gates.length > 1) {
    console.log(`▸ ${gates.length} gates, up to ${Math.min(limit, gates.length)} at a time`)
  } else if (gates[0] !== undefined) console.log(`▸ ${gates[0].id}  $ ${gates[0].cmd}`)

  await new Promise((waveDone) => {
    let inFlight = 0
    const pump = () => {
      while (!state.failed && !interrupted && inFlight < limit && next < gates.length) {
        const i = next++
        const gate = gates[i]
        if (gate === undefined) continue
        inFlight++
        void runGate(gate).then((o) => {
          inFlight--
          outcomes[i] = o
          if (!o.ok) state.failed = true
          flush()
          pump()
        })
      }
      if (inFlight === 0) waveDone(undefined)
    }
    pump()
  })

  for (let i = printed; i < gates.length; i++) {
    const gate = gates[i]
    if (gate !== undefined && outcomes[i] === undefined)
      results.push({ gate, status: 'skip', ms: 0 })
  }
}

/** @param {Result[]} results @param {number} wallMs */
function summary(results, wallMs) {
  const width = Math.max(...results.map((r) => r.gate.id.length), 4)
  const total = results.reduce((s, r) => s + r.ms, 0)
  console.log(`\n${'gate'.padEnd(width)}  status  time`)
  for (const r of results) {
    const status = r.status === 'pass' ? 'ok' : r.status === 'fail' ? 'FAIL' : 'skip'
    console.log(
      `${r.gate.id.padEnd(width)}  ${status.padEnd(6)}  ${r.status === 'skip' ? '-' : fmt(r.ms)}`,
    )
  }
  console.log(`\nwall ${fmt(wallMs)}, sum of gate times ${fmt(total)}`)
}

async function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (err) {
    console.error(`ready: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(2)
  }

  let gates = selectGates(GATES, { ci: opts.ci })
  const inject = (process.env.CASCIVO_READY_INJECT_FAIL ?? '').split(',').filter(Boolean)
  const unknown = inject.filter((id) => !gates.some((g) => g.id === id))
  if (unknown.length > 0) {
    console.error(
      `ready: CASCIVO_READY_INJECT_FAIL names gates this mode does not run: ${unknown.join(', ')}`,
    )
    process.exit(2)
  }
  if (inject.length > 0)
    gates = gates.map((g) => (inject.includes(g.id) ? { ...g, cmd: INJECTED_FAIL } : g))

  const waves = planWaves(gates, { serial: opts.serial })
  const mode = `${opts.ci ? 'ready:ci' : 'ready'}${opts.serial ? ' (serial)' : ''}`

  if (opts.list) {
    console.log(
      `${mode}: ${gates.length} gates in ${waves.length} waves (concurrency ${opts.concurrency})`,
    )
    waves.forEach((w, i) => {
      console.log(`${String(i + 1).padStart(2)}. ${w.concurrent ? 'concurrent' : 'serial'}`)
      for (const g of w.gates) console.log(`      ${g.id.padEnd(30)} ${g.cmd}`)
    })
    return
  }

  const onSignal = (sig) => {
    if (interrupted) return
    interrupted = true
    console.error(`\nready: ${sig}, stopping ${running.size} running gate(s)`)
    for (const child of running) kill(child)
  }
  process.on('SIGINT', () => onSignal('SIGINT'))
  process.on('SIGTERM', () => onSignal('SIGTERM'))

  console.log(`${mode}: ${gates.length} gates, concurrency ${opts.serial ? 1 : opts.concurrency}`)
  const start = performance.now()
  const state = { failed: false }
  /** @type {Result[]} */
  const results = []
  for (const wave of waves) {
    if (state.failed || interrupted) {
      for (const gate of wave.gates) results.push({ gate, status: 'skip', ms: 0 })
      continue
    }
    await runWave(wave, opts.serial ? 1 : opts.concurrency, state, results)
  }
  summary(results, performance.now() - start)

  if (interrupted) process.exit(130)
  if (state.failed) {
    const failed = results.filter((r) => r.status === 'fail').map((r) => r.gate.id)
    console.error(`\nready: FAILED (${failed.join(', ')})`)
    process.exit(1)
  }
  console.log(`\nready: all ${results.length} gates passed`)
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
