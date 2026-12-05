import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { openSession, resolveTarget, type PageLike } from '../shared/browser.ts'
import { inPage } from '../shared/inpage.ts'
import {
  INTERACTIVE_SELECTOR,
  MOBILE_HEIGHT,
  MOBILE_WIDTHS,
  measureOverflow,
  measureTapTargets,
} from '../shared/mobile.ts'
import { readStorageState } from '../shared/storage-state.ts'
import { loadTokens, scaleNames } from '../shared/tokens.ts'
import { parseDesignMd, type Declared } from './declared.ts'
import { evaluate } from './evaluate.ts'
import spec from './spec.json' with { type: 'json' }
import type { Finding, Score } from './types.ts'

export { parseDesignMd } from './declared.ts'
export type { Declared, DeclaredValue } from './declared.ts'
export { formatCheck } from './format.ts'
export type { Category, Finding as CheckFinding, FindingValue, Level, Score } from './types.ts'

/** Options for {@link check}. */
export interface CheckOptions {
  /** Desktop viewport width for the accessibility, token and hierarchy rules (default 1280). */
  width?: number
  /**
   * Path to the project's `DESIGN.md`. The tokens in its front matter (`colors`, `spacing`,
   * `rounded`, `typography.*.fontSize`) count as on-scale. A missing file is an error.
   * Custom properties the page defines on `:root` count either way.
   */
  design?: string
  /**
   * Path to a Playwright `storageState` JSON (cookies + localStorage), loaded into every
   * browser context so a page behind a login can be audited. Create it once with
   * `npx playwright codegen --save-storage=auth.json <url>`. Keep it out of git.
   */
  storageState?: string
}

/** What {@link check} found on one page. */
export interface CheckResult {
  /** The URL or file path that was audited. */
  target: string
  /** True when the page resolves cascivo tokens, so values are matched against them. */
  cascivo: boolean
  /** 0-100 per category and overall. */
  score: Score
  /** Findings, most serious first; like findings are merged with a count. */
  findings: Finding[]
}

/** Desktop viewport the non-mobile rules measure at. */
const DESKTOP: { width: number; height: number } = spec.desktop

/** A page with more elements than this is sampled, in document order. */
const MAX_ELEMENTS: number = spec.maxElements

/** WCAG 2.2 AA and everything below it. */
const NOTHING: Declared = { color: [], space: [], text: [], radius: [] }

function readDeclared(path: string | undefined): Declared {
  if (path === undefined) return NOTHING
  let source: string
  try {
    source = readFileSync(path, 'utf8')
  } catch {
    throw new Error(`@cascivo/design: cannot read ${path} (--design)`)
  }
  return parseDesignMd(source)
}

const AXE_TAGS: string[] = spec.a11y.axeTags

function axeSource(): string {
  const mod: unknown = createRequire(import.meta.url)('axe-core')
  if (
    typeof mod === 'object' &&
    mod !== null &&
    'source' in mod &&
    typeof mod.source === 'string'
  ) {
    return mod.source
  }
  throw new Error('@cascivo/design: axe-core did not export its source')
}

async function runAxe(page: PageLike): Promise<unknown> {
  await page.evaluate(axeSource())
  return page.evaluate(async (tags: string[]) => {
    const axe = (globalThis as { axe?: { run: (ctx: unknown, opts: unknown) => Promise<unknown> } })
      .axe
    if (!axe) return null
    return axe.run(document, {
      runOnly: { type: 'tag', values: tags },
      // The `contrast` rule below measures the same thing and names a fix.
      rules: { 'color-contrast': { enabled: false } },
      resultTypes: ['violations'],
    })
  }, AXE_TAGS)
}

/**
 * Audit a rendered page: mobile overflow and touch targets, WCAG 2.2 AA (axe-core),
 * text contrast, token adherence and visual hierarchy.
 *
 * Tokens the project declares for itself are part of the scale: custom properties the page
 * defines on `:root`, and the front matter of the `DESIGN.md` named by `options.design`.
 *
 * Deterministic: fixed viewports, reduced motion, animations off, no model involved.
 * Needs the optional `playwright` peer.
 *
 * @param target - An http(s) or `file:` URL, or a path to an `.html` file.
 * @param options - Viewport settings.
 */
export async function check(target: string, options: CheckOptions = {}): Promise<CheckResult> {
  const url = resolveTarget(target)
  // Read first: a wrong path must fail before a browser is started.
  const declared = readDeclared(options.design)
  const state =
    options.storageState === undefined ? undefined : readStorageState(options.storageState)
  const session = await openSession(state)
  try {
    const phone = await session.open(url, {
      width: spec.mobile.targetWidth,
      height: MOBILE_HEIGHT,
      touch: true,
    })
    const overflow = await measureOverflow(phone, MOBILE_WIDTHS)
    await phone.setViewportSize({ width: spec.mobile.targetWidth, height: MOBILE_HEIGHT })
    const targets = await measureTapTargets(phone, INTERACTIVE_SELECTOR)

    const page = await session.open(url, {
      width: options.width ?? DESKTOP.width,
      height: DESKTOP.height,
    })
    const desktop = await page.evaluate(inPage, {
      names: scaleNames(loadTokens()),
      declared,
      overflow: null,
      targets: null,
      elements: true,
      outline: true,
      maxElements: MAX_ELEMENTS,
    })
    const axe = await runAxe(page)
    return { target, ...evaluate({ desktop, overflow, targets, axe }) }
  } finally {
    await session.close()
  }
}
