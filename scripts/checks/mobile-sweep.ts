/**
 * Reusable mobile-overflow + touch-target assertions for Playwright tests.
 * Mirrors apps/site/test/mobile.spec.ts patterns.
 *
 * The measuring lives in @cascivo/design (`cascivo design check` runs the same sweep on an
 * adopter's page); this file only turns the numbers into thrown assertions.
 */
import type { Page } from '@playwright/test'
import {
  MIN_TARGET_PX,
  MOBILE_WIDTHS,
  measureOverflow,
  measureTapTargets,
} from '../../packages/design/src/shared/mobile.ts'

export { MOBILE_WIDTHS }

/**
 * Assert zero horizontal overflow at the given viewport widths.
 * Sets viewport size, waits for layout, checks scrollWidth <= innerWidth.
 */
export async function assertNoOverflow(
  page: Page,
  widths: readonly number[] = MOBILE_WIDTHS,
): Promise<void> {
  for (const m of await measureOverflow(page, widths)) {
    if (m.scrollWidth > m.innerWidth) {
      throw new Error(
        `Horizontal overflow at ${m.width}px: scrollWidth=${m.scrollWidth} > innerWidth=${m.innerWidth}` +
          (m.offenders.length > 0 ? ` (${m.offenders.join(', ')})` : ''),
      )
    }
  }
}

/**
 * Assert all interactive elements matched by selector have a rendered hit area >= 44px
 * on a coarse-pointer (touch) context. Call this with a Playwright context that has
 * hasTouch: true, isMobile: true so @media (pointer: coarse) rules apply.
 *
 * NOTE: This uses getBoundingClientRect which reflects the visual box. If your component
 * uses padding/pseudo-element hit-area expansion, this may undercount. Adjust selector
 * to match the actual hit area element.
 */
export async function assertTapTargets(
  page: Page,
  selector: string,
  minPx: number = MIN_TARGET_PX,
): Promise<void> {
  const failures = (await measureTapTargets(page, selector))
    .filter((t) => Math.min(t.width, t.height) < minPx)
    .map(
      (t) => `  ${selector} "${t.text}": ${Math.min(t.width, t.height).toFixed(1)}px < ${minPx}px`,
    )
  if (failures.length > 0) {
    throw new Error(`Tap targets below ${minPx}px (coarse pointer):\n${failures.join('\n')}`)
  }
}
