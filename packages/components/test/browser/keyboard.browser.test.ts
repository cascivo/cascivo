/**
 * Keyboard and a11y regressions that only a real browser can see (sprint 2026-12 WS7).
 *
 * jsdom focuses `display: none` and `visibility: hidden` nodes, has no top layer and no
 * `showModal()`, and lays nothing out. Each bug below passed its jsdom test while being broken
 * in every browser: the Menu focused its first item before `showPopover()` ran (K1), the
 * AlertDialog was a popover that let Tab and clicks reach the page behind it (K3), the
 * DatePicker's grid never received focus (K4), and the DateRangePicker panel scrolled the page
 * sideways at phone widths while closed (L1).
 *
 * Source, not `dist`: the fixture is bundled from `src/` with vite so a fix is tested before
 * any package build. Run: `pnpm --filter @cascivo/components test:browser`.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { after, before, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { Browser, BrowserContext, Page } from '@playwright/test'
import { chromium } from '@playwright/test'
import { build } from 'vite-plus'
import { chromiumNote, resolveChromium } from '../../../../scripts/checks/lib/chromium.ts'

const COMPONENTS = fileURLToPath(new URL('../..', import.meta.url))
const FIXTURE = fileURLToPath(new URL('./keyboard-fixture.tsx', import.meta.url))
const require = createRequire(import.meta.url)
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')

/** The breakpoint sweep from CLAUDE.md: every component must fit these without scrolling. */
const NARROW_WIDTHS = [320, 360, 390, 414] as const

let browser: Browser
let context: BrowserContext
let page: Page
let script = ''
let styles = ''

async function bundle(): Promise<void> {
  const result = await build({
    configFile: false,
    root: COMPONENTS,
    logLevel: 'silent',
    mode: 'development',
    define: { 'process.env.NODE_ENV': JSON.stringify('development') },
    build: {
      write: false,
      minify: false,
      cssCodeSplit: false,
      rollupOptions: { input: FIXTURE, output: { format: 'iife' } },
    },
  })
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) =>
    'output' in r ? r.output : [],
  )
  for (const out of outputs) {
    if (out.type === 'chunk') script += out.code
    else if (out.fileName.endsWith('.css')) styles += String(out.source)
  }
  assert.ok(script.length > 0, 'fixture bundle produced no JavaScript')
  assert.ok(styles.length > 0, 'fixture bundle produced no CSS')
}

async function mount(scene: string, width = 1024): Promise<void> {
  await page.setViewportSize({ width, height: 800 })
  await page.setContent(
    `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width">` +
      `<style>${styles}</style></head><body><div id="root"></div>` +
      // `</script>` cannot appear inside a bundled string literal here; the bundle is ours.
      `<script>${script}</script></body></html>`,
  )
  await page.evaluate((s) => window.__mount(s), scene)
}

/** Accessible-ish description of the focused element, for readable assertion failures. */
function describeFocus(): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement
    if (!el || el === document.body) return 'BODY'
    const role = el.getAttribute('role') ?? el.tagName.toLowerCase()
    const name = el.getAttribute('aria-label') ?? el.textContent?.trim() ?? ''
    return `${role}:${name}`
  })
}

/**
 * Wait (briefly) for focus to settle on `expected`, then assert. Popover `toggle` events and
 * `requestAnimationFrame` focus land a task after the key press, so a single read races them.
 */
async function expectFocus(expected: string, message?: string): Promise<void> {
  const deadline = Date.now() + 2000
  let actual = await describeFocus()
  while (actual !== expected && Date.now() < deadline) {
    await page.waitForTimeout(25)
    actual = await describeFocus()
  }
  assert.equal(actual, expected, message)
}

function logged(): Promise<string[]> {
  return page.evaluate(() => window.__log)
}

async function axe(selector = 'main'): Promise<string[]> {
  await page.addScriptTag({ content: AXE })
  return page.evaluate(async (sel) => {
    // Only the component's own rules: the bare fixture page has no landmarks or title.
    const res = await (
      window as unknown as {
        axe: {
          run: (
            ctx: Element | Document,
            opts: object,
          ) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }>
        }
      }
    ).axe.run(document.querySelector(sel) ?? document, {
      rules: { region: { enabled: false }, 'page-has-heading-one': { enabled: false } },
    })
    return res.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
    )
  }, selector)
}

describe('keyboard and a11y in a real browser (WS7)', () => {
  before(async () => {
    await bundle()
    const executablePath = resolveChromium(chromium.executablePath())
    console.log(chromiumNote(executablePath))
    browser = await chromium.launch(executablePath ? { executablePath } : {})
    context = await browser.newContext({ reducedMotion: 'reduce' })
  })

  beforeEach(async () => {
    await page?.close()
    page = await context.newPage()
  })

  after(async () => {
    await browser?.close()
  })

  describe('Menu (K1)', () => {
    it('focuses the first enabled item once the popover is open', async () => {
      await mount('menu')
      await page.getByRole('button', { name: 'Actions' }).click()
      await expectFocus('menuitem:Edit')
    })

    it('opens from the keyboard with ArrowDown, Enter and Space', async () => {
      for (const key of ['ArrowDown', 'Enter', ' ']) {
        await mount('menu')
        await page.getByRole('button', { name: 'Actions' }).focus()
        await page.keyboard.press(key === ' ' ? 'Space' : key)
        await expectFocus('menuitem:Edit', `trigger key ${JSON.stringify(key)}`)
      }
    })

    it('arrows, Home/End and typeahead move between enabled items', async () => {
      await mount('menu')
      await page.getByRole('button', { name: 'Actions' }).click()
      await expectFocus('menuitem:Edit')
      await page.keyboard.press('ArrowDown')
      await expectFocus('menuitem:Duplicate', 'skips the disabled item and separator')
      await page.keyboard.press('End')
      await expectFocus('menuitem:Delete')
      await page.keyboard.press('Home')
      await expectFocus('menuitem:Edit')
      await page.keyboard.press('d')
      await expectFocus('menuitem:Duplicate')
      await page.keyboard.press('Enter')
      assert.deepEqual(await logged(), ['duplicate'])
    })

    it('Escape closes it and returns focus to the trigger', async () => {
      await mount('menu')
      await page.getByRole('button', { name: 'Actions' }).click()
      await page.keyboard.press('Escape')
      await expectFocus('button:Actions')
    })

    it('passes axe while open', async () => {
      await mount('menu')
      await page.getByRole('button', { name: 'Actions' }).click()
      assert.deepEqual(await axe('body'), [])
    })
  })

  describe('TreeView (K2)', () => {
    it('handles keys on the focused level-3 item only', async () => {
      await mount('tree')
      await page.getByRole('treeitem', { name: 'leaf-a' }).focus()
      await page.keyboard.press('ArrowDown')
      await expectFocus('treeitem:leaf-b')
      await page.keyboard.press('Enter')
      assert.deepEqual(await logged(), ['select:leaf-b'])
      await expectFocus('treeitem:leaf-b')
      const expanded = await page
        .getByRole('treeitem', { name: 'root', exact: true })
        .getAttribute('aria-expanded')
      assert.equal(expanded, 'true', 'Enter on a leaf must not collapse the root')
    })

    it('passes axe', async () => {
      await mount('tree')
      assert.deepEqual(await axe(), [])
    })
  })

  describe('AlertDialog (K3)', () => {
    it('is modal: focus starts on Cancel, the page behind is inert, Escape is ignored', async () => {
      await mount('alert')
      await page.getByRole('button', { name: 'Delete project' }).click()
      await expectFocus('button:Cancel')

      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Tab')
        const where = await page.evaluate(() => {
          const el = document.activeElement
          return el?.closest('dialog') ? 'inside' : el === document.body ? 'body' : 'outside'
        })
        assert.notEqual(where, 'outside', `Tab #${i + 1} escaped the dialog`)
      }

      const behind = await page.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Behind')
        const r = btn!.getBoundingClientRect()
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === btn
      })
      assert.equal(behind, false, 'the page behind the dialog is still hit-testable')

      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('dialog[open]').count(), 1, 'Escape closed the dialog')
      assert.deepEqual(await logged(), [])
    })

    it('returns focus to the opener after a choice', async () => {
      await mount('alert')
      await page.getByRole('button', { name: 'Delete project' }).click()
      await page.getByRole('button', { name: 'Cancel' }).click()
      assert.deepEqual(await logged(), ['cancel'])
      assert.equal(await page.locator('dialog[open]').count(), 0)
      await expectFocus('button:Delete project')
    })

    it('passes axe while open', async () => {
      await mount('alert')
      await page.getByRole('button', { name: 'Delete project' }).click()
      assert.deepEqual(await axe('body'), [])
    })
  })

  describe('DatePicker (K4)', () => {
    // Both motion settings: the popup's own `visibility` transition broke the default one,
    // and a reduced-motion rule on the day buttons broke the other.
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
      it(`a keyboard open focuses the selected day (motion: ${reducedMotion})`, async () => {
        await page.emulateMedia({ reducedMotion })
        await mount('date-picker')
        await page.getByRole('combobox').focus()
        await page.keyboard.press('ArrowDown')
        await expectFocus('gridcell:Saturday, March 14, 2026')
      })

      it(`with no value, a keyboard open focuses today (motion: ${reducedMotion})`, async () => {
        await page.emulateMedia({ reducedMotion })
        await mount('date-picker-empty')
        await page.getByRole('combobox').focus()
        await page.keyboard.press('ArrowDown')
        await page.waitForFunction(
          () => document.activeElement?.getAttribute('role') === 'gridcell',
          undefined,
          { timeout: 2000 },
        )
        const today = await page.evaluate(() =>
          document.activeElement?.getAttribute('aria-current'),
        )
        assert.equal(today, 'date')
      })
    }

    it('passes axe while open', async () => {
      await mount('date-picker')
      await page.getByRole('combobox').focus()
      await page.keyboard.press('ArrowDown')
      assert.deepEqual(await axe(), [])
    })
  })

  describe('DateRangePicker (L1)', () => {
    for (const width of NARROW_WIDTHS) {
      it(`does not scroll the page sideways at ${width}px, closed or open`, async () => {
        await mount('date-range-picker', width)
        const closed = await page.evaluate(() => document.documentElement.scrollWidth)
        assert.ok(closed <= width, `closed: scrollWidth ${closed} > ${width}`)
        await page.getByRole('combobox').click()
        const open = await page.evaluate(() => document.documentElement.scrollWidth)
        assert.ok(open <= width, `open: scrollWidth ${open} > ${width}`)
        // The panel scrolls on its block axis on a short screen, which would also hide a
        // sideways overflow inside it: the months themselves must fit.
        const inner = await page.evaluate(() => {
          const panel = document.querySelector('[role="dialog"]')!
          return { scroll: panel.scrollWidth, client: panel.clientWidth }
        })
        assert.ok(inner.scroll <= inner.client, `panel content ${inner.scroll} > ${inner.client}`)
      })
    }

    it('fits a coarse-pointer phone with 44px targets (320px, touch)', async () => {
      const touch = await browser.newContext({
        hasTouch: true,
        isMobile: true,
        reducedMotion: 'reduce',
      })
      const prev = page
      page = await touch.newPage()
      try {
        await mount('date-range-picker', 320)
        await page.getByRole('combobox').tap()
        const m = await page.evaluate(() => {
          const panel = document.querySelector('[role="dialog"]')!
          const small = [...panel.querySelectorAll('button:not([disabled])')]
            .map((b) => b.getBoundingClientRect())
            .filter((r) => Math.min(r.width, r.height) < 43.5).length
          return {
            doc: document.documentElement.scrollWidth,
            scroll: panel.scrollWidth,
            client: panel.clientWidth,
            small,
          }
        })
        assert.ok(m.doc <= 320, `page scrollWidth ${m.doc}`)
        assert.ok(m.scroll <= m.client, `panel content ${m.scroll} > ${m.client}`)
        assert.equal(m.small, 0, `${m.small} buttons under 44px on a coarse pointer`)
      } finally {
        await touch.close()
        page = prev
      }
    })

    it('leaves layout while closed: nothing after it is pushed down', async () => {
      await mount('date-range-picker', 360)
      const gap = await page.evaluate(() => {
        const trigger = document.querySelector('[role="combobox"]')!.getBoundingClientRect()
        const p = [...document.querySelectorAll('p')].find(
          (x) => x.textContent === 'After the picker',
        )
        return p!.getBoundingClientRect().top - trigger.bottom
      })
      assert.ok(gap < 40, `the closed panel still takes ${gap}px of layout`)
    })

    it('stacks its two months below 40rem', async () => {
      await mount('date-range-picker', 390)
      await page.getByRole('combobox').click()
      const tops = await page.evaluate(() =>
        [...document.querySelectorAll('[role="dialog"] [role="grid"]')].map(
          (g) => g.getBoundingClientRect().top,
        ),
      )
      assert.equal(tops.length, 2)
      assert.ok(tops[1]! > tops[0]!, `months side by side at 390px (tops ${tops.join(', ')})`)
    })

    it('keeps its two months side by side when there is room', async () => {
      await mount('date-range-picker', 1024)
      await page.getByRole('combobox').click()
      const tops = await page.evaluate(() =>
        [...document.querySelectorAll('[role="dialog"] [role="grid"]')].map(
          (g) => g.getBoundingClientRect().top,
        ),
      )
      assert.equal(tops[0], tops[1])
    })

    it('passes axe while open', async () => {
      await mount('date-range-picker', 390)
      await page.getByRole('combobox').click()
      assert.deepEqual(await axe(), [])
    })
  })

  describe('Menubar (K5)', () => {
    it('ArrowRight/ArrowLeft inside an open menu move to the next/previous menu', async () => {
      await mount('menubar')
      await page.getByRole('menuitem', { name: 'File' }).focus()
      await page.keyboard.press('ArrowDown')
      await expectFocus('menuitem:New')
      await page.keyboard.press('ArrowRight')
      await expectFocus('menuitem:Undo')
      assert.equal(
        await page.getByRole('menuitem', { name: 'File' }).getAttribute('aria-expanded'),
        'false',
      )
      await page.keyboard.press('ArrowLeft')
      await expectFocus('menuitem:New')
      await page.keyboard.press('ArrowLeft')
      await expectFocus('menuitem:Zoom', 'wraps from the first menu to the last')
      await page.keyboard.press('Escape')
      await expectFocus('menuitem:View')
    })

    it('passes axe while open', async () => {
      await mount('menubar')
      await page.getByRole('menuitem', { name: 'File' }).click()
      assert.deepEqual(await axe(), [])
    })
  })
})
