/**
 * The mobile sweep: horizontal overflow at the four phone widths, and touch-target sizes.
 *
 * Measurement only. `check` turns the numbers into findings; the repo's own Playwright
 * helpers (`scripts/checks/mobile-sweep.ts`) turn them into assertions.
 */
import { settle, type PageLike } from './browser.ts'
import spec from '../check/spec.json' with { type: 'json' }
import { inPage, type InPageInput, type OverflowSample, type TargetSample } from './inpage.ts'

/** The phone widths every cascivo surface must fit without scrolling sideways. */
export const MOBILE_WIDTHS: readonly number[] = spec.mobile.widths

/** Viewport height used for the sweep. */
export const MOBILE_HEIGHT: number = spec.mobile.height

/** WCAG 2.5.5 target size, and `--cascivo-target-min-coarse` (2.75rem). */
export const MIN_TARGET_PX: number = spec.mobile.minTargetPx

/** WCAG 2.2 AA (2.5.8) floor: below this a target fails outright. */
export const MIN_TARGET_AA_PX: number = spec.mobile.minTargetAaPx

/** What counts as something a finger has to hit. */
export const INTERACTIVE_SELECTOR: string = spec.mobile.interactiveSelector

const OFF: InPageInput = {
  names: null,
  declared: null,
  overflow: null,
  targets: null,
  elements: false,
  outline: false,
  maxElements: 0,
}

/** One viewport width and what the page did at it. */
export interface OverflowMeasure extends OverflowSample {
  width: number
}

/** Resize to each width in turn and measure `scrollWidth` against the viewport. */
export async function measureOverflow(
  page: PageLike,
  widths: readonly number[] = MOBILE_WIDTHS,
): Promise<OverflowMeasure[]> {
  const out: OverflowMeasure[] = []
  for (const width of widths) {
    await page.setViewportSize({ width, height: MOBILE_HEIGHT })
    await settle(page)
    const { overflow } = await page.evaluate(inPage, { ...OFF, overflow: width })
    if (overflow) out.push({ width, ...overflow })
  }
  return out
}

/**
 * Size every visible element matching `selector`.
 *
 * Only meaningful on a touch context (`hasTouch` + `isMobile`), where
 * `@media (pointer: coarse)` rules apply.
 */
export async function measureTapTargets(
  page: PageLike,
  selector: string = INTERACTIVE_SELECTOR,
): Promise<TargetSample[]> {
  const { targets } = await page.evaluate(inPage, { ...OFF, targets: selector })
  return targets
}
