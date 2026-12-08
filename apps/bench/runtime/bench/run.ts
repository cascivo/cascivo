/**
 * Runtime bench for the heavy components: mount, interaction latency and DOM size against a
 * production build of this app, driven by trusted Playwright input.
 *
 *   node bench/run.ts [label] [--no-build]
 *
 * Writes results/<label>.json (default label "current") and prints a markdown table.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser, type Page } from 'playwright'
import { formatMs, median } from './stats.ts'

const APP_DIR = fileURLToPath(new URL('..', import.meta.url))
const PORT = 4196
const RUNS = 3
const VIEWPORT = { width: 1280, height: 800 }
// Event Timing entries are delivered after the paint they measure; give them time to arrive.
const SETTLE_MS = 300

interface Measure {
  scenario: string
  name: string
  /** Puts the page in the state the measured input starts from (not timed). */
  setup?: (page: Page) => Promise<void>
  /** The measured input. Absent: the measurement is the mount itself. */
  act?: (page: Page) => Promise<void>
}

const openCombobox = async (page: Page) => {
  await page.getByRole('combobox').click()
}
const focusCommandInput = async (page: Page) => {
  await page.click('dialog input[role="combobox"]')
}

const MEASURES: Measure[] = [
  ...['table-1k', 'table-10k'].flatMap((scenario): Measure[] => [
    { scenario, name: 'mount' },
    { scenario, name: 'sort', act: (p) => p.click('thead th[aria-sort] button') },
    // The Checkbox input sits under its styled control, so the click goes to its <label>,
    // exactly where a user's pointer lands.
    {
      scenario,
      name: 'select-all',
      act: (p) => p.click('thead label:has(input[type="checkbox"])'),
    },
    {
      scenario,
      name: 'select-one',
      act: (p) => p.click('tbody tr:nth-child(3) label:has(input[type="checkbox"])'),
    },
  ]),
  { scenario: 'combobox-5k', name: 'mount' },
  {
    scenario: 'combobox-5k',
    name: 'type',
    setup: openCombobox,
    act: (p) => p.keyboard.press('1'),
  },
  {
    scenario: 'combobox-5k',
    name: 'arrow-down',
    setup: openCombobox,
    act: (p) => p.keyboard.press('ArrowDown'),
  },
  { scenario: 'command-menu-5k', name: 'mount' },
  {
    scenario: 'command-menu-5k',
    name: 'type',
    setup: focusCommandInput,
    act: (p) => p.keyboard.press('1'),
  },
  {
    scenario: 'command-menu-5k',
    name: 'arrow-down',
    setup: focusCommandInput,
    act: (p) => p.keyboard.press('ArrowDown'),
  },
  { scenario: 'line-10k', name: 'mount' },
  { scenario: 'line-150k', name: 'mount' },
]

interface Sample {
  ms: number
  nodes: number
  /** `event`: max Event Timing duration; `raf`: no entry ≥16ms, rAF-after-input timer. */
  source: 'mount' | 'event' | 'raf'
}

interface Result {
  scenario: string
  measure: string
  medianMs?: number
  medianNodes?: number
  samples: Sample[]
  /** `throws`: the component itself threw while rendering; `failed`: the harness could not measure. */
  status?: 'throws' | 'failed'
  error?: string
}

type Failure = { status: 'throws' | 'failed'; error: string }

/** What the page-side probe records; lives on `window.__bench`. */
interface Probe {
  start: number | undefined
  rafEnd: number | undefined
  durations: number[]
}

function parseArgs(argv: string[]) {
  const flags = argv.filter((a) => a.startsWith('--'))
  const label = argv.find((a) => !a.startsWith('--')) ?? 'current'
  // The label becomes a file name: keep it to one plain path segment.
  if (!/^[\w.-]+$/.test(label)) throw new Error(`invalid label "${label}" (use [A-Za-z0-9_.-])`)
  return { label, build: !flags.includes('--no-build') }
}

function build() {
  // Always rebuild by default: the app compiles the components from source, so a stale dist
  // would silently measure the code before the edit under test.
  const result = spawnSync('pnpm', ['exec', 'vp', 'build'], { cwd: APP_DIR, stdio: 'inherit' })
  if (result.status !== 0) throw new Error('build failed')
}

async function servePreview(): Promise<() => void> {
  // A server already on the port (another checkout's bench) answers the readiness probe below
  // before strictPort has stopped ours, and its stale build gets measured. Refuse up front.
  const stranger = await fetch(`http://localhost:${PORT}/`).then(
    () => true,
    () => false,
  )
  if (stranger) throw new Error(`port ${PORT} is already serving: stop that server first`)
  // detached: pnpm wraps the server, so only a process-group signal stops the whole tree.
  const child: ChildProcess = spawn(
    'pnpm',
    ['exec', 'vp', 'preview', '--port', String(PORT), '--strictPort'],
    { cwd: APP_DIR, stdio: 'ignore', detached: true },
  )
  const stop = () => {
    if (child.pid === undefined) return
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {
      /* already gone */
    }
  }
  let exited = false
  child.once('exit', () => {
    exited = true
  })
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    // strictPort makes a taken port exit the server; without this check a stranger holding
    // the port would answer and be measured instead.
    if (exited) throw new Error(`preview exited before serving — is port ${PORT} taken?`)
    try {
      const res = await fetch(`http://localhost:${PORT}/`)
      if (res.ok) return stop
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  stop()
  throw new Error(`timed out waiting for preview on port ${PORT}`)
}

/**
 * The catalog Playwright may expect a different browser build than the one installed
 * (e.g. a container with a pre-provisioned browser). Fall back to an explicit executable
 * rather than downloading one.
 */
async function launchBrowser(): Promise<Browser> {
  const explicit = process.env['BENCH_CHROMIUM']
  if (explicit) return chromium.launch({ executablePath: explicit })
  try {
    return await chromium.launch()
  } catch (error) {
    const root = process.env['PLAYWRIGHT_BROWSERS_PATH']
    const candidates = root ? [join(root, 'chromium_headless_shell'), join(root, 'chromium')] : []
    const found = candidates.find((path) => existsSync(path))
    if (!found) throw error
    return chromium.launch({ executablePath: found })
  }
}

async function loadScenario(browser: Browser, scenario: string) {
  const context = await browser.newContext({ viewport: VIEWPORT })
  const page = await context.newPage()
  // Loads are slow at 150k points; an input that cannot land should fail fast instead.
  page.setDefaultNavigationTimeout(120_000)
  page.setDefaultTimeout(30_000)
  await page.goto(`http://localhost:${PORT}/?scenario=${scenario}`)
  // 'attached', not the default 'visible': an empty body (a chart that threw) or one whose only
  // content is a modal in the top layer has no box, so it never counts as visible.
  await page.waitForSelector('body[data-bench-ready="1"]', { state: 'attached', timeout: 120_000 })
  const state = await page.evaluate(() => ({
    mountMs: Number(document.body.dataset['benchMountMs']),
    error: document.body.dataset['benchError'],
    nodes: document.querySelectorAll('*').length,
  }))
  return { page, ...state }
}

async function settle(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0))),
      ),
  )
  await page.waitForTimeout(SETTLE_MS)
}

/** Install the Event Timing observer and the rAF fallback timer before the measured input. */
async function arm(page: Page) {
  await page.evaluate(() => {
    const probe: Probe = { start: undefined, rafEnd: undefined, durations: [] }
    ;(window as unknown as { __bench: Probe }).__bench = probe
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) probe.durations.push(entry.duration)
    }).observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit)
    // Every event of the interaction re-arms the timer, so the fallback ends after the frame
    // following the LAST handler (a click's pointerdown and click can land in separate tasks).
    const onInput = (event: Event) => {
      probe.start ??= event.timeStamp
      requestAnimationFrame(() =>
        setTimeout(() => {
          probe.rafEnd = performance.now()
        }, 0),
      )
    }
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'input', 'keyup']) {
      document.addEventListener(type, onInput, { capture: true })
    }
  })
}

async function sampleOnce(browser: Browser, measure: Measure): Promise<Sample | Failure> {
  const loaded = await loadScenario(browser, measure.scenario)
  const { page } = loaded
  try {
    if (loaded.error) return { status: 'throws', error: loaded.error }
    if (!measure.act) return { ms: loaded.mountMs, nodes: loaded.nodes, source: 'mount' }
    if (measure.setup) {
      await measure.setup(page)
      await settle(page)
    }
    await arm(page)
    await measure.act(page)
    await settle(page)
    const probe = await page.evaluate(() => (window as unknown as { __bench: Probe }).__bench)
    const nodes = await page.evaluate(() => document.querySelectorAll('*').length)
    if (probe.durations.length > 0) {
      return { ms: Math.max(...probe.durations), nodes, source: 'event' }
    }
    if (probe.start === undefined || probe.rafEnd === undefined) {
      return { status: 'failed', error: 'no input observed' }
    }
    return { ms: probe.rafEnd - probe.start, nodes, source: 'raf' }
  } finally {
    await page.context().close()
  }
}

async function runMeasure(browser: Browser, measure: Measure): Promise<Result> {
  const samples: Sample[] = []
  for (let i = 0; i < RUNS; i++) {
    const sample = await sampleOnce(browser, measure).catch((error: unknown): Failure => ({
      status: 'failed',
      error: error instanceof Error ? (error.message.split('\n')[0] ?? '') : String(error),
    }))
    if ('error' in sample) {
      const { scenario, name } = measure
      return { scenario, measure: name, samples, status: sample.status, error: sample.error }
    }
    samples.push(sample)
  }
  const result: Result = { scenario: measure.scenario, measure: measure.name, samples }
  const ms = median(samples.map((s) => s.ms))
  const nodes = median(samples.map((s) => s.nodes))
  if (ms !== undefined) result.medianMs = ms
  if (nodes !== undefined) result.medianNodes = Math.round(nodes)
  return result
}

function toMarkdown(results: Result[]): string {
  const lines = [
    '| Scenario | Measure | Median (ms) | DOM nodes | Runs (ms) |',
    '| --- | --- | ---: | ---: | --- |',
  ]
  for (const r of results) {
    const ms = r.status ?? formatMs(r.medianMs)
    const nodes = r.medianNodes === undefined ? '—' : String(r.medianNodes)
    const runs = r.error
      ? r.error.replaceAll('|', '\\|')
      : r.samples.map((s) => formatMs(s.ms) + (s.source === 'raf' ? '*' : '')).join(', ')
    lines.push(`| ${r.scenario} | ${r.measure} | ${ms} | ${nodes} | ${runs} |`)
  }
  return lines.join('\n')
}

async function main() {
  const { label, build: shouldBuild } = parseArgs(process.argv.slice(2))
  if (shouldBuild || !existsSync(join(APP_DIR, 'dist/index.html'))) build()
  const stop = await servePreview()
  const browser = await launchBrowser()
  const results: Result[] = []
  try {
    for (const measure of MEASURES) {
      const result = await runMeasure(browser, measure)
      results.push(result)
      const shown = result.status
        ? `${result.status} (${result.error})`
        : `${formatMs(result.medianMs)}ms`
      console.log(
        `${measure.scenario} ${measure.name}: ${shown}, ${result.medianNodes ?? '—'} nodes`,
      )
    }
  } finally {
    const version = browser.version()
    await browser.close()
    stop()
    const sha = spawnSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: APP_DIR,
      encoding: 'utf8',
    })
    const report = {
      label,
      date: new Date().toISOString(),
      commit: sha.stdout.trim(),
      environment: {
        browser: `Chromium ${version} (headless)`,
        viewport: VIEWPORT,
        cpus: cpus().length,
        node: process.version,
        runs: RUNS,
      },
      results,
    }
    mkdirSync(join(APP_DIR, 'results'), { recursive: true })
    const out = join(APP_DIR, 'results', `${label}.json`)
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`)
    console.log(`\n${toMarkdown(results)}\n\n* rAF fallback (no Event Timing entry ≥16ms)\n`)
    console.log(`wrote ${out}`)
  }
}

await main()
