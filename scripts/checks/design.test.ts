/**
 * `@cascivo/design` in a real browser: `check` and `see` against two fixture pages.
 *
 * The package's own unit tests cover every rule as a pure function over measurements.
 * What they cannot cover is the measuring: the in-page collector is serialised with
 * `Function.prototype.toString`, so a bundler helper leaking into it, a CSP veto, or a
 * colour syntax the canvas cannot read only shows up in Chromium. So this runs the **built**
 * package (`dist/`, what an adopter installs), like `computed:check`.
 *
 *   - good.html: a small cascivo-token page with nothing wrong → score 100, no findings.
 *   - bad.html:  breaks every rule once → each rule id is reported, with its fix.
 *
 * Deterministic by construction (fixed viewports, reduced motion, `file:` fixtures, no
 * network); the last test audits twice and requires identical output.
 *
 * Run: `pnpm design:check` (requires a prior `pnpm build`).
 */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromiumNote, resolveChromium } from './lib/chromium.ts'

const PKG = join(import.meta.dirname, '../../packages/design')
const GOOD = join(PKG, 'test/fixtures/good.html')
const BAD = join(PKG, 'test/fixtures/bad.html')
const OWN = join(PKG, 'test/fixtures/own-tokens.html')
const OWN_MD = join(PKG, 'test/fixtures/own-tokens.DESIGN.md')

type Design = typeof import('../../packages/design/src/index.ts')
let design: Design
let out: string

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string): { width: number; height: number } {
  const buf = readFileSync(file)
  assert.equal(buf.subarray(1, 4).toString('latin1'), 'PNG', `${file} is not a PNG`)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

before(async () => {
  const dist = join(PKG, 'dist/index.js')
  assert.ok(existsSync(dist), 'packages/design/dist is missing: run `pnpm build` first')
  // Playwright is a devDependency of the package, not of the repo root.
  const require = createRequire(join(PKG, 'package.json'))
  const { chromium } = await import(pathToFileURL(require.resolve('playwright')).href).then(
    (m) => m.default ?? m,
  )
  const resolved = resolveChromium(chromium.executablePath())
  console.log(chromiumNote(resolved))
  if (resolved) process.env['CASCIVO_CHROMIUM'] = resolved
  design = await import(pathToFileURL(dist).href)
  out = mkdtempSync(join(tmpdir(), 'cascivo-design-check-'))
})

after(() => {
  if (out) rmSync(out, { recursive: true, force: true })
})

describe('cascivo design check', () => {
  it('a clean cascivo page scores 100 with no findings', async () => {
    const result = await design.check(GOOD)
    assert.deepEqual(
      result.findings.map((f) => design.formatCheck({ ...result, findings: [f] }).split('\n')[1]),
      [],
    )
    assert.equal(result.cascivo, true, 'the inlined --cascivo-* tokens should be detected')
    assert.equal(result.score.total, 100)
  })

  it('a broken page reports every rule, each with a fix', async () => {
    const result = await design.check(BAD)
    const rules = new Set(result.findings.map((f) => f.rule))
    for (const rule of [
      'overflow',
      'touch-target',
      'axe/image-alt',
      'contrast',
      'scale/spacing',
      'hierarchy/h1',
      'hierarchy/heading-order',
      'hierarchy/body-text',
      'hierarchy/line-length',
      'hierarchy/font-sizes',
    ]) {
      assert.ok(rules.has(rule), `expected a "${rule}" finding, got: ${[...rules].join(', ')}`)
    }
    assert.equal(result.cascivo, false)
    assert.ok(result.findings.every((f) => f.fix.length > 0 && f.message.length > 0))
    assert.ok(result.score.total < 70, `score ${result.score.total} should be well under 100`)
    for (const category of ['mobile', 'a11y', 'contrast', 'tokens', 'hierarchy'] as const) {
      assert.ok(result.score.categories[category] < 100, `${category} should lose points`)
    }

    const overflow = result.findings.find((f) => f.rule === 'overflow')!
    assert.equal(overflow.level, 'error')
    assert.match(overflow.message, /^scrolls sideways at 320\/360\/390\/414px/)
    assert.equal(overflow.selector, 'div.wide')

    const contrast = result.findings.find((f) => f.rule === 'contrast')!
    assert.match(contrast.message, /:1, needs 4\.5:1 \(#aaaaaa on #f4f4f4\)$/)
    assert.match(contrast.fix, /^color: #[0-9a-f]{6} or stronger$/)

    const spacing = result.findings.find((f) => f.rule === 'scale/spacing')!
    assert.equal(spacing.fix, 'use 12px or 16px')

    const tiny = result.findings.find((f) => f.rule === 'touch-target')!
    assert.equal(tiny.level, 'error')
  })

  it('counts :root custom properties as on-scale, and DESIGN.md tokens with `design`', async () => {
    const tokens = (r: Awaited<ReturnType<Design['check']>>): string[] =>
      r.findings.filter((f) => f.category === 'tokens').map((f) => f.rule)
    // --brand and --hero-pad are the page's own; #7c2d12 and 5px are in no stylesheet token.
    const bare = await design.check(OWN)
    assert.equal(bare.cascivo, true)
    assert.deepEqual(tokens(bare).sort(), ['token/color', 'token/radius'])
    const declared = await design.check(OWN, { design: OWN_MD })
    assert.deepEqual(tokens(declared), [])
    assert.equal(declared.score.categories.tokens, 100)
    await assert.rejects(design.check(OWN, { design: join(PKG, 'nope.md') }), /cannot read/)
  })

  it('formats as one line per finding under a score line, capped by max', async () => {
    const result = await design.check(BAD)
    const lines = design.formatCheck(result, 3).split('\n')
    assert.match(
      lines[0]!,
      /^score \d+\/100 — mobile \d+ · a11y \d+ · contrast \d+ · tokens \d+ · hierarchy \d+ — \d+ errors?, \d+ warnings?$/,
    )
    assert.equal(lines.length, 5)
    for (const line of lines.slice(1, 4)) assert.match(line, /^(error|warn) \S+ .*— .+ → .+$/)
    assert.match(lines[4]!, /^… \d+ more/)
    assert.ok(lines[1]!.startsWith('error '), 'errors come first')
  })

  it('gives identical output on a second run', async () => {
    const a = await design.check(BAD)
    const b = await design.check(BAD)
    assert.deepEqual(a, b)
  })

  it('rejects a target that is not a page, before launching anything', async () => {
    await assert.rejects(design.check('nope'), /not a URL or an \.html file/)
  })
})

describe('cascivo design see', () => {
  it('saves a PNG at the viewport size and a short digest', async () => {
    const path = join(out, 'good.png')
    const result = await design.see(GOOD, { width: 390, out: path })
    assert.equal(result.path, path)
    assert.deepEqual(pngSize(path), result.image)
    assert.equal(result.image.width, 390)
    const lines = result.digest.split('\n')
    assert.ok(lines.length <= 40, `digest is ${lines.length} lines`)
    assert.match(lines[0]!, /^Good page — viewport 390×800, page 390×\d+$/)
    assert.ok(
      lines.some((l) => /^ {2}banner 0,0 390×\d+$/.test(l)),
      result.digest,
    )
    assert.ok(
      lines.includes(
        '  navigation "Main" ' + lines.find((l) => l.includes('navigation'))!.split('"Main" ')[1],
      ),
    )
    assert.ok(lines.includes('  h1 Pricing that scales with you'))
    assert.ok(lines.includes('    h2 Plans'))
    assert.ok(lines.includes('off-scale (cascivo tokens): none'))
  })

  it('downscales a tall capture so the long edge is 1280', async () => {
    const path = join(out, 'bad.png')
    const result = await design.see(BAD, { out: path })
    // 1280 wide, 2000 tall → clipped to two screens (1600) → scaled by 0.8
    assert.deepEqual(result.image, { width: 1024, height: 1280 })
    assert.deepEqual(pngSize(path), { width: 1024, height: 1280 })
    assert.ok(result.digest.includes('off-scale (4px grid):'))
    assert.ok(result.digest.includes('padding 13px is off the 4px grid → use 12px or 16px'))
  })
})
