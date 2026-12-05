/**
 * Small marks shared by the instrument charts (CompassRose, Gauge, Bullet, Meter): a trend
 * arrow and the heading formatter. Pure render, no state, SSR-safe.
 */
import { quantize } from '../engine/shape'

/** Direction a reading is moving in. */
export type InstrumentTrend = 'up' | 'down' | 'steady'

/**
 * A recommended span on an instrument, in the chart's value units (degrees on a compass).
 * On a compass `to < from` wraps through north.
 */
export interface InstrumentRange {
  from: number
  to: number
  /** Fill colour. Defaults to the theme's success colour. */
  color?: string
}

/** Default fill of a recommended range. */
export const RECOMMENDED_COLOR = 'var(--cascivo-color-success)'

/** English fallbacks for the accessible text of a trend. */
export const TREND_TEXT: Record<InstrumentTrend, string> = {
  up: 'rising',
  down: 'falling',
  steady: 'steady',
}

/** Format a heading as three zero-padded whole degrees (`5.4` → `005`, `359.6` → `000`). */
export function formatHeading(degrees: number): string {
  const whole = Math.round(degrees) % 360
  const wrapped = whole < 0 ? whole + 360 : whole
  return String(wrapped).padStart(3, '0')
}

export interface TrendArrowProps {
  trend: InstrumentTrend
  /** Centre of the arrow. */
  x: number
  y: number
  /** Arrow height (and width) in px. */
  size?: number
  fill?: string
}

/**
 * A triangle pointing up (rising), down (falling) or right (steady). Decorative — the
 * owning chart puts the trend into its accessible text.
 */
export function TrendArrow({
  trend,
  x,
  y,
  size = 8,
  fill = 'var(--cascivo-color-foreground-muted)',
}: TrendArrowProps) {
  const h = size / 2
  const q = quantize
  const d =
    trend === 'up'
      ? `M${q(x - h)},${q(y + h)}L${q(x)},${q(y - h)}L${q(x + h)},${q(y + h)}Z`
      : trend === 'down'
        ? `M${q(x - h)},${q(y - h)}L${q(x)},${q(y + h)}L${q(x + h)},${q(y - h)}Z`
        : `M${q(x - h)},${q(y - h)}L${q(x + h)},${q(y)}L${q(x - h)},${q(y + h)}Z`
  return <path d={d} fill={fill} aria-hidden="true" data-trend={trend} />
}
