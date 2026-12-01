#!/usr/bin/env node
/**
 * The grader's path for the livo arm, outside the monorepo (PLAN W5 "isolated install"): copy the
 * starter to a temp dir, install ONLY its package.json and `vendor/` into a sibling `deps` dir with
 * `npm install --ignore-scripts` (workspace packages do not resolve there), link that
 * `node_modules` into the app, then `vite build` and `tsc --noEmit`.
 *
 * Exit 0 on success; prints the failing step's output otherwise. `--keep` leaves the temp dir.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const STARTER = join(ROOT, 'apps/bench/agent/baselines/livo/starter')

function step(name, cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 300_000 })
  if (r.status !== 0) {
    throw new Error(`${name} failed (${cmd} ${args.join(' ')}):\n${r.stdout}${r.stderr}`)
  }
  process.stdout.write(`ok  ${name}\n`)
}

/**
 * Runs the whole path. `inspect(distDir)` runs after the build, before the temp dir is removed
 * (unless `keep`), and its result is returned.
 */
export function isolatedStarter({ keep = false, starter = STARTER, inspect } = {}) {
  const work = mkdtempSync(join(tmpdir(), 'livo-isolated-'))
  try {
    const app = join(work, 'app')
    const deps = join(work, 'deps')
    cpSync(starter, app, { recursive: true, filter: (s) => !s.includes('node_modules') })
    mkdirSync(deps)
    cpSync(join(app, 'package.json'), join(deps, 'package.json'))
    if (existsSync(join(app, 'vendor')))
      cpSync(join(app, 'vendor'), join(deps, 'vendor'), { recursive: true })
    step(
      'npm install --ignore-scripts',
      'npm',
      ['install', '--ignore-scripts', '--no-audit', '--no-fund'],
      deps,
    )
    symlinkSync(join(deps, 'node_modules'), join(app, 'node_modules'), 'dir')
    step('vite build', join(deps, 'node_modules/.bin/vite'), ['build'], app)
    step('tsc --noEmit', join(deps, 'node_modules/.bin/tsc'), ['--noEmit'], app)
    return inspect?.(join(app, 'dist'))
  } finally {
    if (!keep) rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    isolatedStarter({ keep: process.argv.includes('--keep') })
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`)
    process.exit(1)
  }
}
