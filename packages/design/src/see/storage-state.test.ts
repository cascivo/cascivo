import { createServer } from 'node:http'
import { mkdtempSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { see } from './index.ts'

// Real Chromium: the cookie in the state file must reach the server through the browser.
describe('see with storageState', () => {
  it('sends a cookie from the state file and exposes localStorage to the page', async () => {
    const server = createServer((req, res) => {
      const who = /(?:^|; )sid=([^;]*)/.exec(req.headers.cookie ?? '')?.[1] ?? 'anonymous'
      res.setHeader('content-type', 'text/html')
      res.end(
        `<!doctype html><html lang="en"><head><title>t</title></head><body><main>` +
          `<h1>user ${who}</h1><h2 id="ls"></h2></main>` +
          `<script>document.getElementById('ls').textContent='ls '+localStorage.getItem('k')</script>` +
          `</body></html>`,
      )
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    const dir = mkdtempSync(join(tmpdir(), 'cv-see-ss-'))
    const state = join(dir, 'auth.json')
    writeFileSync(
      state,
      JSON.stringify({
        cookies: [{ name: 'sid', value: 'alice', domain: '127.0.0.1', path: '/' }],
        origins: [{ origin, localStorage: [{ name: 'k', value: 'stored' }] }],
      }),
    )
    try {
      const out = join(dir, 'shot.png')
      const anon = await see(origin, { out }).catch((e: unknown) => e)
      if (anon instanceof Error && /playwright|Executable/.test(anon.message)) {
        console.warn('skipped: no browser', anon.message)
        return
      }
      const authed = await see(origin, { out, storageState: state })
      expect(typeof anon === 'object' && anon && 'digest' in anon ? anon.digest : '').toContain(
        'anonymous',
      )
      expect(authed.digest).toContain('user alice')
      expect(authed.digest).toContain('ls stored')
    } finally {
      server.close()
    }
  }, 60_000)
})
