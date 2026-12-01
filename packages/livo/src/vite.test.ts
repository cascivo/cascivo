import { join } from 'node:path'
import { build } from 'vite-plus'
import { describe, expect, it } from 'vitest'
import { livo } from './vite.ts'

describe('livo() vite preset', () => {
  it('compiles livo JSX with the Solid compiler and inlines @cascivo/css classes', async () => {
    const pkg = join(import.meta.dirname, '..')
    const res = await build({
      root: join(pkg, 'fixtures/vite'),
      configFile: false,
      logLevel: 'silent',
      plugins: [livo()],
      resolve: {
        alias: [{ find: /^@cascivo\/livo$/, replacement: join(pkg, 'src/index.ts') }],
      },
      build: { write: false, lib: { entry: 'app.tsx', formats: ['es'] } },
    })
    const out = (Array.isArray(res) ? res[0]! : res) as {
      output: { type: string; code?: string }[]
    }
    const code = out.output.map((o) => o.code ?? '').join('')
    expect(code).toContain('cv-card-card')
    // The whole class map would carry every unit's names.
    expect(code).not.toContain('cv-accordion')
    // Compiled by dom-expressions (template cloning), not left as JSX.
    expect(code).not.toContain('jsx(')
    expect(code).toMatch(/cloneNode|template|insert/)
  })
})
