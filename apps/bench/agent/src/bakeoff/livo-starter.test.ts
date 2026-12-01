import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../../../../..')
const STARTER = join(ROOT, 'apps/bench/agent/baselines/livo/starter')

function node(script: string, args: string[] = []) {
  return spawnSync(process.execPath, [join(ROOT, script), ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  })
}

describe('livo starter tarball', () => {
  it('is vendored', () => {
    expect(existsSync(join(STARTER, 'vendor/cascivo-livo-0.1.0.tgz'))).toBe(true)
  })

  // Builds and packs packages/livo again and compares file contents (not gzip bytes) with the
  // vendored tarball, so source changes cannot ship without re-vendoring.
  it('matches what packages/livo packs to', { timeout: 120_000 }, () => {
    const r = node('scripts/livo/pack-starter.mjs', ['--check'])
    expect(r.stderr, 'run `node scripts/livo/pack-starter.mjs`').toBe('')
    expect(r.status).toBe(0)
  })
})

// The grader's path (install outside the monorepo, vite build, tsc) needs the npm registry, so
// it runs in CI or on demand; locally it says why it did not run.
describe('livo starter in isolation', () => {
  const enabled = process.env['CI'] !== undefined || process.env['LIVO_ISOLATED'] === '1'
  it('installs from the tarball, builds and type-checks', { timeout: 360_000 }, () => {
    if (!enabled) {
      process.stderr.write(
        'SKIPPED isolated starter install: needs the npm registry; set CI or LIVO_ISOLATED=1 to run\n',
      )
      return
    }
    const r = node('scripts/livo/isolated-starter.mjs')
    expect(r.stderr).toBe('')
    expect(r.status).toBe(0)
  })
})
