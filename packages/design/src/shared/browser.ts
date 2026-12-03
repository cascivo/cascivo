/**
 * Playwright, behind the smallest interface `check` and `see` need.
 *
 * Playwright is an optional peer, so its types must not appear in this package's published
 * declarations: an agent that only plans a page has no `playwright` to resolve them from.
 * These structural types are satisfied by Playwright's real `Page`.
 */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { StorageState } from './storage-state.ts'

/** The part of a Playwright `Page` this package drives. */
export interface PageLike {
  setViewportSize(size: { width: number; height: number }): Promise<void>
  evaluate<R, A>(fn: ((arg: A) => R | Promise<R>) | string, arg?: A): Promise<R>
  goto(url: string, options?: { waitUntil?: 'load' }): Promise<unknown>
  addStyleTag(options: { content: string }): Promise<unknown>
  waitForLoadState(state: 'networkidle', options?: { timeout?: number }): Promise<void>
  screenshot(options?: {
    type?: 'png'
    clip?: { x: number; y: number; width: number; height: number }
    fullPage?: boolean
  }): Promise<Uint8Array>
}

interface ContextLike {
  newPage(): Promise<PageLike>
  close(): Promise<void>
}

interface BrowserLike {
  newContext(options: Record<string, unknown>): Promise<ContextLike>
  close(): Promise<void>
}

interface ChromiumLike {
  launch(options?: Record<string, unknown>): Promise<BrowserLike>
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** One line an agent can act on, instead of Node's `ERR_MODULE_NOT_FOUND` stack. */
export const PLAYWRIGHT_MISSING =
  '@cascivo/design: check and see need Playwright. Run: pnpm add -D playwright && pnpm exec playwright install chromium'

async function loadChromium(): Promise<ChromiumLike> {
  let mod: unknown
  try {
    mod = await import('playwright')
  } catch {
    throw new Error(PLAYWRIGHT_MISSING)
  }
  // ESM named export, or the CJS namespace under `default`.
  const ns = isRecord(mod) && isRecord(mod['default']) && !mod['chromium'] ? mod['default'] : mod
  const chromium = isRecord(ns) ? ns['chromium'] : undefined
  if (!isRecord(chromium) || typeof chromium['launch'] !== 'function') {
    throw new Error(PLAYWRIGHT_MISSING)
  }
  return chromium as unknown as ChromiumLike
}

/**
 * Turn a CLI target into something `page.goto` accepts.
 *
 * Only http(s) URLs, `file:` URLs and existing `.html` files: a bare word like `page`
 * would otherwise be fetched as a relative URL and fail with a browser error.
 */
export function resolveTarget(target: string, cwd: string = process.cwd()): string {
  if (/^(https?|file):\/\//i.test(target)) return target
  const path = resolve(cwd, target)
  if (!/\.html?$/i.test(path)) {
    throw new Error(`@cascivo/design: "${target}" is not a URL or an .html file`)
  }
  if (!existsSync(path)) throw new Error(`@cascivo/design: no such file: ${path}`)
  return pathToFileURL(path).href
}

/** Viewport settings for one page. */
export interface PageOptions {
  width: number
  height: number
  /** Emulate a touch phone, so `@media (pointer: coarse)` rules apply. */
  touch?: boolean
}

/** A running browser that opens settled, motionless pages. */
export interface Session {
  open(url: string, options: PageOptions): Promise<PageLike>
  blank(): Promise<PageLike>
  close(): Promise<void>
}

// Belt and braces with `reducedMotion: 'reduce'`: a page that ignores the media query
// would still be measured mid-transition.
const FREEZE_CSS =
  '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;caret-color:transparent!important}'

/** Wait until layout and fonts have settled: two frames after `document.fonts.ready`. */
export async function settle(page: PageLike): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((done) => {
      requestAnimationFrame(() => requestAnimationFrame(() => done()))
    })
  })
}

/** Launch Chromium. The caller must `close()` the session. */
export async function openSession(storageState?: StorageState): Promise<Session> {
  const chromium = await loadChromium()
  // CASCIVO_CHROMIUM: a sandbox image often ships a Chromium other than the build
  // Playwright pins (same override the repo's browser canaries honour).
  const executablePath = process.env['CASCIVO_CHROMIUM']
  const browser = await chromium.launch(executablePath ? { executablePath } : {})
  const contexts: ContextLike[] = []

  const context = async (options: PageOptions): Promise<ContextLike> => {
    const ctx = await browser.newContext({
      viewport: { width: options.width, height: options.height },
      // Everything that could differ between two machines is pinned.
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      colorScheme: 'light',
      locale: 'en-US',
      timezoneId: 'UTC',
      hasTouch: options.touch === true,
      isMobile: options.touch === true,
      // The audit injects axe-core and a style tag; a page's CSP must not veto the audit.
      bypassCSP: true,
      ...(storageState ? { storageState } : {}),
    })
    contexts.push(ctx)
    return ctx
  }

  return {
    async open(url, options) {
      const page = await (await context(options)).newPage()
      await page.goto(url, { waitUntil: 'load' })
      // An app that renders after `load` gets a moment; a page that polls forever does
      // not hold the audit hostage.
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => undefined)
      await page.addStyleTag({ content: FREEZE_CSS })
      await settle(page)
      return page
    },
    async blank() {
      return (await context({ width: 16, height: 16 })).newPage()
    },
    async close() {
      for (const ctx of contexts) await ctx.close().catch(() => undefined)
      await browser.close()
    },
  }
}
