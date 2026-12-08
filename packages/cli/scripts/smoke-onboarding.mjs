#!/usr/bin/env node
// Onboarding smoke test: `create → add → doctor --ci` in a temp dir, against the registry the
// site build ships (apps/site/public), served locally so the run needs no network.
// Needs a built CLI (packages/cli/dist) and the npm registry (the scaffold's dependencies are
// installed for real, as an adopter would). Exits non-zero on the first failing step.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../../..')
const publicDir = join(root, 'apps/site/public')
const cli = join(root, 'packages/cli/bin/cascivo.mjs')

const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname))
  const file = join(publicDir, path)
  if (!file.startsWith(publicDir) || !existsSync(file) || extname(file) !== '.json') {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'content-type': 'application/json' }).end(readFileSync(file))
})
await new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(undefined)))
const address = server.address()
const port = typeof address === 'object' && address ? address.port : 0
const registry = `http://127.0.0.1:${port}/registry.json`

const dir = mkdtempSync(join(tmpdir(), 'cascivo-smoke-'))
const env = { ...process.env, CASCIVO_REGISTRY: registry, CASCIVO_CACHE_DIR: join(dir, '.cache') }
// Run as `pnpm onboarding:smoke`, the CLI inherits pnpm's user agent and installs with pnpm
// into the npm app this test scaffolds. An adopter's shell has no such variable.
for (const key of Object.keys(env)) if (key.startsWith('npm_')) delete env[key]

/** Async, so the in-process registry server keeps answering while the CLI runs. */
function step(label, args, cwd, bin = [process.execPath, cli]) {
  return new Promise((ok) => {
    const [cmd, ...pre] = bin
    const p = spawn(cmd, [...pre, ...args], { cwd, env, stdio: 'pipe' })
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (out += d))
    p.on('close', (code) => {
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${label} (exit ${code})`)
      if (code !== 0) console.log(out)
      ok(code === 0)
    })
  })
}

let passed = false
try {
  const app = join(dir, 'demo')
  passed =
    (await step('create demo --yes', ['create', 'demo', '--yes'], dir)) &&
    (await step('npm install', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], app, [
      'npm',
    ])) &&
    (await step('add button', ['add', 'button', '--yes'], app)) &&
    (await step('doctor --ci', ['doctor', '--ci'], app))
} finally {
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
process.exitCode = passed ? 0 : 1
