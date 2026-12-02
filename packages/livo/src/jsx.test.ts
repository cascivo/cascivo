import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const pkg = resolve(import.meta.dirname, '..')
const fixture = join(pkg, 'fixtures/jsx')

function tsc(files: Record<string, string>): { ok: boolean; out: string } {
  // Outside the repo tree: `paths` resolves `@cascivo/livo` to this package's source instead.
  const dir = mkdtempSync(join(tmpdir(), 'livo-jsx-'))
  try {
    cpSync(fixture, dir, { recursive: true })
    for (const [name, code] of Object.entries(files)) writeFileSync(join(dir, name), code)
    const config = JSON.parse(
      readFileSync(join(fixture, 'tsconfig.json'), 'utf8').replace(/^\s*\/\/.*$/gm, ''),
    ) as {
      compilerOptions: object
    }
    writeFileSync(
      join(dir, 'tsconfig.json'),
      JSON.stringify({
        extends: join(pkg, '../../tsconfig.base.json'),
        compilerOptions: {
          ...config.compilerOptions,
          baseUrl: dir,
          paths: {
            '@cascivo/livo': [join(pkg, 'src/index.ts')],
            '@cascivo/livo/jsx-runtime': [join(pkg, 'src/jsx.d.ts')],
            '@cascivo/livo/jsx-dev-runtime': [join(pkg, 'src/jsx.d.ts')],
          },
        },
        files: ['ok.tsx', ...Object.keys(files)],
      }),
    )
    try {
      execFileSync(join(pkg, 'node_modules/.bin/tsc'), ['--noEmit', '-p', dir], {
        encoding: 'utf8',
        stdio: 'pipe',
      })
      return { ok: true, out: '' }
    } catch (e) {
      return { ok: false, out: String((e as { stdout?: string }).stdout) }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Each case spawns a real tsc run (~6s on CI runners), so the 5s default times out.
describe('jsxImportSource "@cascivo/livo"', { timeout: 30_000 }, () => {
  it('accepts a clean file', () => {
    expect(tsc({})).toEqual({ ok: true, out: '' })
  })
  it('rejects className', () => {
    const r = tsc({ 'bad.tsx': 'export const b = <div className="x" />\n' })
    expect(r.ok).toBe(false)
    expect(r.out).toContain('bad.tsx')
    expect(r.out).toContain('className')
  })
  it('rejects htmlFor', () => {
    const r = tsc({ 'bad.tsx': 'export const b = <label htmlFor="x" />\n' })
    expect(r.ok).toBe(false)
    expect(r.out).toContain('htmlFor')
  })
  it('does not resolve react', () => {
    const r = tsc({ 'bad.tsx': "import React from 'react'\nexport const r = React\n" })
    expect(r.ok).toBe(false)
    expect(r.out).toContain("'react'")
  })
  it('does not resolve a side-effect import of react', () => {
    const r = tsc({ 'bad.tsx': "import 'react'\nexport const r = 1\n" })
    expect(r.ok).toBe(false)
    expect(r.out).toContain("'react'")
  })
})
