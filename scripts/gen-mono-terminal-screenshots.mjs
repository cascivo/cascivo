import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const root = resolve(import.meta.dirname, '..')
const out = resolve(root, 'apps/site/public/screenshots/cascivo-mono')
const port = Number(process.env.SHOT_PORT ?? 4193)
const base = (process.env.MONO_TERMINAL_URL ?? `http://127.0.0.1:${port}`).replace(/\/$/, '')
const shots = [
  {
    file: 'terminal-shell-light.png',
    scenario: 'shell',
    scenarioLabel: 'Shell',
    theme: 'light',
    themeLabel: 'Light',
    weight: 400,
    weightLabel: 'Regular',
    ligatures: false,
  },
  {
    file: 'terminal-code-dark.png',
    scenario: 'code',
    scenarioLabel: 'Code',
    theme: 'dark',
    themeLabel: 'Dark',
    weight: 400,
    weightLabel: 'Regular',
    ligatures: true,
  },
  {
    file: 'terminal-tui-dark.png',
    scenario: 'tui',
    scenarioLabel: 'TUI',
    theme: 'dark',
    themeLabel: 'Dark',
    weight: 700,
    weightLabel: 'Bold',
    ligatures: false,
  },
]

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(base)
      if (response.ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`preview did not start at ${base}`)
}

async function choose(page, label) {
  await page.getByRole('radio', { name: label, exact: true }).click()
}

async function setState(page, shot) {
  await choose(page, shot.scenarioLabel)
  await choose(page, shot.weightLabel)
  await choose(page, shot.themeLabel)
  const toggle = page.getByRole('switch', { name: 'Drawn ligatures (ss04)', exact: true })
  if ((await toggle.getAttribute('aria-checked')) !== String(shot.ligatures)) await toggle.click()
  await page.waitForFunction((expected) => {
    const element = document.querySelector('[data-testid="mono-terminal"]')
    return (
      element?.getAttribute('data-sample') === expected.scenario &&
      element?.getAttribute('data-terminal-theme') === expected.theme &&
      element?.getAttribute('data-weight') === String(expected.weight) &&
      element?.getAttribute('data-ligatures') === (expected.ligatures ? 'on' : 'off')
    )
  }, shot)
  await page.evaluate(async (weight) => {
    const sample = 'git status --short ✓ ┌─ █'
    await document.fonts.load(`${weight} 16px "Cascivo Mono"`, sample)
    await document.fonts.ready
    if (!document.fonts.check(`${weight} 16px "Cascivo Mono"`, sample)) {
      throw new Error(`Cascivo Mono ${weight} did not load`)
    }
  }, shot.weight)
}

let server

function stopServer() {
  if (!server) return
  if (server.pid !== undefined && process.platform !== 'win32') {
    try {
      process.kill(-server.pid, 'SIGTERM')
    } catch {}
  } else {
    server.kill('SIGTERM')
  }
}

if (!process.env.MONO_TERMINAL_URL) {
  if (!existsSync(resolve(root, 'apps/site/dist/index.html'))) {
    throw new Error('Build the site first: pnpm --filter @cascivo/site build')
  }
  server = spawn(
    'pnpm',
    ['exec', 'vp', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: resolve(root, 'apps/site'),
      stdio: 'ignore',
      detached: process.platform !== 'win32',
    },
  )
  try {
    await waitForServer()
  } catch (error) {
    stopServer()
    throw error
  }
}

let browser
try {
  browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : undefined,
  )
  mkdirSync(out, { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    timezoneId: 'UTC',
  })
  await page.goto(`${base}/cascivo-mono`, { waitUntil: 'networkidle' })
  const section = page.locator('#cs-terminal')
  await section.waitFor()
  for (const shot of shots) {
    await setState(page, shot)
    await section.scrollIntoViewIfNeeded()
    await section.screenshot({ path: resolve(out, shot.file), animations: 'disabled' })
    console.log(`wrote apps/site/public/screenshots/cascivo-mono/${shot.file}`)
  }
} finally {
  await browser?.close()
  stopServer()
}
