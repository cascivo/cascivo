#!/usr/bin/env node
/**
 * Builds `packages/livo` and packs it into the livo starter's `vendor/` as
 * `cascivo-livo-0.1.0.tgz` (PLAN D3 a): the grader installs the starter outside the monorepo,
 * where workspace packages do not resolve, so the starter depends on this tarball by `file:`.
 *
 * Deterministic on purpose: `npm pack` fixes entry mtimes and sorts entries, the build output has
 * content-hashed chunk names, and the manifest is generated. The drift test in apps/bench/agent
 * packs again (`--check`) and compares {@link tarballContentHash} with the vendored file, so a source change
 * without re-running this script fails `pnpm ready`.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const LIVO = join(ROOT, 'packages/livo')
export const TARBALL = 'cascivo-livo-0.1.0.tgz'
export const VENDORED = join(ROOT, 'apps/bench/agent/baselines/livo/starter/vendor', TARBALL)

/** Builds the package and packs it into `outDir`; returns the tarball path. */
export function packLivo(outDir) {
  execFileSync(process.execPath, ['scripts/build-dist.ts'], { cwd: LIVO, stdio: 'pipe' })
  mkdirSync(outDir, { recursive: true })
  const stdout = execFileSync(
    'npm',
    ['pack', '--ignore-scripts', '--silent', '--pack-destination', outDir],
    { cwd: join(LIVO, 'dist/pack'), encoding: 'utf8' },
  )
  const file = stdout.trim().split('\n').pop() ?? ''
  if (file !== TARBALL) throw new Error(`npm pack produced "${file}", expected ${TARBALL}`)
  return join(outDir, file)
}

/** `[path, bytes]` of every regular file in a tarball (ustar/pax, which is what npm writes). */
export function tarEntries(tgz) {
  const tar = gunzipSync(readFileSync(tgz))
  const out = []
  let pax
  for (let off = 0; off + 512 <= tar.length;) {
    const head = tar.subarray(off, off + 512)
    if (head.every((b) => b === 0)) break
    const field = (a, b) => head.subarray(a, b).toString('utf8').replace(/\0.*$/s, '')
    const size = parseInt(field(124, 136).trim() || '0', 8)
    const type = field(156, 157)
    const prefix = field(345, 500)
    const body = tar.subarray(off + 512, off + 512 + size)
    off += 512 + Math.ceil(size / 512) * 512
    if (type === 'x') {
      const m = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8'))
      pax = m?.[1]
    } else if (type === '0' || type === '') {
      out.push([pax ?? (prefix ? `${prefix}/${field(0, 100)}` : field(0, 100)), body])
      pax = undefined
    }
  }
  return out
}

/** Hash of paths and bytes only, so gzip or tar header differences never read as drift. */
export function tarballContentHash(tgz) {
  const h = createHash('sha256')
  for (const [path, body] of tarEntries(tgz).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    h.update(`${path}\0${createHash('sha256').update(body).digest('hex')}\n`)
  }
  return h.digest('hex')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tmp = mkdtempSync(join(tmpdir(), 'livo-pack-'))
  try {
    const tgz = packLivo(tmp)
    if (process.argv.includes('--check')) {
      // Drift check: the vendored tarball must hold exactly what the source packs to.
      const fresh = tarballContentHash(tgz)
      const vendored = existsSync(VENDORED) ? tarballContentHash(VENDORED) : 'missing'
      if (fresh !== vendored) {
        process.stderr.write(
          `livo starter tarball is stale (vendored ${vendored.slice(0, 12)}, source ${fresh.slice(0, 12)}): run \`node scripts/livo/pack-starter.mjs\` and commit the result\n`,
        )
        process.exit(1)
      }
      process.stdout.write(`vendored tarball is current (${fresh.slice(0, 12)})\n`)
      process.exit(0)
    }
    mkdirSync(dirname(VENDORED), { recursive: true })
    copyFileSync(tgz, VENDORED)
    const size = readFileSync(VENDORED).length
    process.stdout.write(
      `packed ${VENDORED} (${size} B, content ${tarballContentHash(VENDORED).slice(0, 12)})\n`,
    )
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
