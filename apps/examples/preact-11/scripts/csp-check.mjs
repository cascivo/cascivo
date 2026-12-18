// Serves the production build under a strict CSP and drives it in Chromium. Fails on any CSP
// violation, console error, page error, missing render, or a store update that does not reach a
// cascivo component. Run: pnpm --filter @cascivo/example-preact-11 test:csp
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const app = fileURLToPath(new URL('..', import.meta.url))
const dist = join(app, 'dist')

if (!process.env.CSP_SKIP_BUILD) {
  execFileSync('pnpm', ['exec', 'vp', 'build'], { cwd: app, stdio: 'ignore' })
}

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "worker-src 'self'",
  "connect-src 'self'",
  "img-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "require-trusted-types-for 'script'",
  "trusted-types 'none'",
].join('; ')

const problems = []

// Static: no inline script/style in the document, one signals-core in the bundle.
const html = readFileSync(join(dist, 'index.html'), 'utf8')
if (/<script(?![^>]*\ssrc=)[^>]*>/i.test(html)) problems.push('inline <script> in index.html')
if (/<style[\s>]/i.test(html) || /\sstyle=/i.test(html)) problems.push('inline style in index.html')
const cores = readdirSync(join(dist, 'assets'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(join(dist, 'assets', f), 'utf8').split('Out-of-order effect').length - 1)
  .reduce((a, b) => a + b, 0)
if (cores !== 1) problems.push(`expected one signals-core in the bundle, found ${cores}`)

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x').pathname
  let file = join(dist, normalize(url === '/' ? '/index.html' : url))
  if (!file.startsWith(dist) || !existsSync(file)) file = join(dist, 'index.html')
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Content-Security-Policy': CSP,
  })
  res.end(readFileSync(file))
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const origin = `http://127.0.0.1:${server.address().port}`

// CSP_CHROMIUM: use a preinstalled Chromium when the pinned Playwright's own build is absent.
const browser = await chromium.launch(
  process.env.CSP_CHROMIUM ? { executablePath: process.env.CSP_CHROMIUM } : {},
)
try {
  const page = await browser.newPage()
  const violations = []
  page.on('console', (m) => {
    if (m.type() === 'error' || /content security policy|trusted type/i.test(m.text()))
      violations.push(`console ${m.type()}: ${m.text()}`)
  })
  page.on('pageerror', (e) => violations.push(`pageerror: ${e.message}`))
  await page.addInitScript(() => {
    window.__csp = []
    document.addEventListener('securitypolicyviolation', (e) =>
      window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    )
  })
  await page.goto(origin)
  await page.getByText('Count: 0').waitFor({ timeout: 10000 })
  await page.getByRole('button', { name: 'Increment' }).click()
  await page.getByText('Count: 1').waitFor({ timeout: 5000 })
  await page.getByRole('button', { name: 'Open dialog' }).click()
  await page.locator('dialog[open]').waitFor({ timeout: 5000 })
  violations.push(
    ...(await page.evaluate(() => window.__csp)).map((v) => `securitypolicyviolation: ${v}`),
  )
  problems.push(...violations)
} finally {
  await browser.close()
  server.close()
}

if (problems.length) {
  console.error(`CSP check failed:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('CSP check passed: rendered, store update + dialog worked, 0 violations')
