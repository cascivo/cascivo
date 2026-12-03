import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { check } from './index.ts'

// Real Chromium: `auto` margins and authored fluid sizes are only visible to the browser.
const PAGE = `<!doctype html><html lang="en"><head><title>t</title><style>
:root{--cascivo-space-1:.25rem;--cascivo-space-2:.5rem;--cascivo-space-3:.75rem;--cascivo-space-4:1rem;
--cascivo-text-base:1rem;--cascivo-text-sm:.875rem;--cascivo-radius-md:.375rem;--fluid:clamp(1rem,3vw,3rem)}
body,h1,p{margin:0}
.wrap{display:flex;flex-direction:column;margin:0 auto;width:20rem;margin-top:auto}
.fl{font-size:clamp(1.1rem,2.3vw,3rem);padding:min(2.7vw,17px)}
.vr{font-size:var(--fluid)}
.rigid{font-size:19px;padding:13px}
</style></head><body><main class="wrap"><h1 class="fl">Fluid</h1><p class="vr">Var fluid</p>
<p class="rigid">Rigid</p></main></body></html>`

async function run(): Promise<Awaited<ReturnType<typeof check>> | null> {
  const dir = mkdtempSync(join(tmpdir(), 'cv-fluid-'))
  const file = join(dir, 'page.html')
  writeFileSync(file, PAGE)
  try {
    return await check(file)
  } catch (e) {
    if (String(e).includes('playwright') || String(e).includes('Executable')) return null
    throw e
  }
}

describe('check in a browser', () => {
  it('does not flag auto margins or authored fluid sizes, but still flags rigid ones', async () => {
    const r = await run()
    if (!r) return
    const values = r.findings.flatMap((f) => f.values?.map((v) => v.value) ?? [])
    expect(values).toContain('font-size 19px')
    expect(values).toContain('padding 13px')
    // auto margins (centring) and the clamp()/min() sizes
    expect(values.filter((v) => v.startsWith('margin'))).toEqual([])
    expect(values.filter((v) => /font-size (?!19px)/.test(v))).toEqual([])
    expect(values.filter((v) => /padding (?!13px)/.test(v))).toEqual([])
  }, 60_000)
})
