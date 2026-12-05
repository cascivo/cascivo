// Tooltip: meter displays a single value, not a discrete datum set — no data-point traversal.
//
// Meter does NOT go through `ChartFrame`: it has no data points, so the tooltip, zoom,
// toolbox and keyboard-traversal machinery would all be dead weight, and its `role="meter"`
// + `aria-valuenow` semantics are not the `role="img"` a frame gives an SVG. It DOES use
// `useChartSize`, because its `width` prop documents container-tracking behaviour and until
// 2026-08 it hard-coded `width = 200` with no viewBox — the doc was simply false. That
// mismatch is what `chart-frame-parity` now checks.
import { useChartSize } from '../../core/use-chart'
import { arcPath } from '../../engine/shape'
import { polarPoint } from '../../engine/polar'
import {
  RECOMMENDED_COLOR,
  TREND_TEXT,
  TrendArrow,
  type InstrumentRange,
  type InstrumentTrend,
} from '../../chrome/instrument'
import styles from './meter.module.css'

export interface MeterThresholds {
  warning?: number
  critical?: number
}

export interface MeterProps {
  value: number
  /**
   * Minimum allowed value.
   *
   * @defaultValue `0`
   * @see the component manifest
   */
  min?: number
  /**
   * Maximum allowed value.
   *
   * @defaultValue `100`
   * @see the component manifest
   */
  max?: number
  label: string
  /**
   * `bar` draws a straight horizontal track; `gauge` draws a half-donut dial.
   *
   * @defaultValue `bar`
   * @see the component manifest
   */
  variant?: 'bar' | 'gauge'
  thresholds?: MeterThresholds
  /** Target value, drawn as a marker on the track. */
  setpoint?: number
  /** Recommended ranges (value units), drawn as a thin strip on the track. */
  recommended?: readonly InstrumentRange[]
  /** Direction the value is moving in, shown as an arrow beside the label. */
  trend?: InstrumentTrend
  /**
   * Fixed SVG width in px. ⚠ **Omit for a responsive chart** — the chart fills and tracks
   * its container via a ResizeObserver; there is no correct pixel number in a responsive
   * grid. A fixed width is clamped to the container (max-inline-size: 100%) so it can never
   * overflow its card, but it also stops the chart growing. `useChartSize` is NOT needed for
   * this — charts call it internally.
   * @see the component manifest
   */
  width?: number
  /**
   * Fixed plot-area height in px — the SVG only; the title, description and legend render
   * outside it. ⚠ **Omit for a responsive chart**, exactly like `width`: height tracks the
   * container via the same `ResizeObserver`, so in a `Card` that stretches to a taller
   * sibling the plot fills the space left over (and falls back to 300px in an auto-height
   * parent). A pinned `height={280}` is what leaves dead space at the bottom of the taller
   * card in a `Grid` (2026-08-31 report §29).
   * @see the component manifest
   */
  height?: number
}

/**
 * Thresholds are absolute values compared against `value`, so the scale bounds play no part.
 * (This took `min`/`max` and ignored them until `noUnusedParameters` said so.)
 */
function fillColor(value: number, thresholds?: MeterThresholds): string {
  if (!thresholds) return 'var(--cascivo-chart-1)'
  const { warning, critical } = thresholds
  if (critical != null && value >= critical) return 'var(--cascivo-color-destructive)'
  if (warning != null && value >= warning) return 'var(--cascivo-color-warning)'
  return 'var(--cascivo-color-success)'
}

export function Meter({
  value,
  min = 0,
  max = 100,
  label,
  variant = 'bar',
  thresholds,
  setpoint,
  recommended,
  trend,
  width: fixedWidth,
  height,
}: MeterProps) {
  // 200 is a SEED, not a default: `useChartSize` overwrites it from the ResizeObserver and
  // only ever writes a measurement > 0, so an unmeasured container keeps the seed.
  const { ref, width: measured } = useChartSize(200, 100)
  const width = fixedWidth ?? measured.value
  const clamped = Math.min(max, Math.max(min, value))
  const ratio = max > min ? (clamped - min) / (max - min) : 0
  const color = fillColor(value, thresholds)
  const span = max - min
  const fracOf = (v: number) => (span > 0 ? (Math.min(max, Math.max(min, v)) - min) / span : 0)
  // Only set when the instrument marks are in use, so a plain meter's a11y tree is unchanged.
  const valueText =
    setpoint === undefined && !trend
      ? undefined
      : [
          String(value),
          setpoint === undefined ? '' : `setpoint ${setpoint}`,
          trend ? TREND_TEXT[trend] : '',
        ]
          .filter(Boolean)
          .join(', ')
  const arrow = trend && (
    <svg width={10} height={10} viewBox="0 0 10 10" aria-hidden="true" className={styles['trend']}>
      <TrendArrow trend={trend} x={5} y={5} size={8} />
    </svg>
  )

  if (variant === 'gauge') {
    const svgH = height ?? 100
    const svgW = width
    const cx = svgW / 2
    const cy = svgH * 0.9
    const outerR = Math.min(cx, cy) - 4
    const innerR = outerR * 0.65
    // Half-donut: from π to 2π (left to right, bottom arc)
    const startAngle = Math.PI
    const endAngle = 2 * Math.PI
    const totalPath = arcPath(cx, cy, outerR, innerR, startAngle, endAngle)
    const fillEnd = startAngle + ratio * Math.PI
    const fillPath = ratio > 0 ? arcPath(cx, cy, outerR, innerR, startAngle, fillEnd) : ''
    const angleOf = (v: number) => startAngle + fracOf(v) * Math.PI

    return (
      <div
        ref={ref}
        className={styles['meter']}
        aria-label={label}
        role="meter"
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={valueText}
      >
        <svg
          className={styles['svg']}
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          aria-hidden="true"
        >
          <path d={totalPath} className={styles['track']} />
          {fillPath && <path d={fillPath} fill={color} />}
          {recommended?.map((r, i) => {
            const a0 = angleOf(Math.min(r.from, r.to))
            const a1 = angleOf(Math.max(r.from, r.to))
            if (a1 <= a0) return null
            return (
              <path
                key={i}
                d={arcPath(cx, cy, innerR - 1, Math.max(0, innerR - 4), a0, a1)}
                fill={r.color ?? RECOMMENDED_COLOR}
                data-recommended=""
              />
            )
          })}
          {setpoint !== undefined &&
            (() => {
              const a = angleOf(setpoint)
              const [x1, y1] = polarPoint(cx, cy, Math.max(0, innerR - 4), a)
              const [x2, y2] = polarPoint(cx, cy, outerR, a)
              return (
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="var(--cascivo-color-foreground)"
                  strokeWidth={2}
                  data-setpoint=""
                />
              )
            })()}
        </svg>
        <div className={styles['gaugeLabel']}>
          {label}: {value}
          {arrow}
        </div>
      </div>
    )
  }

  // Bar variant — fill animated via CSS scale transform (compositor-safe)
  // Note: we use scaleX transform on the fill rect, not width/inline-size transition
  const barH = height ?? 12
  const barW = width

  return (
    <div
      ref={ref}
      className={styles['meter']}
      aria-label={label}
      role="meter"
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuetext={valueText}
    >
      <svg
        className={`${styles['svg']} ${styles['bar']}`}
        width={barW}
        height={barH}
        viewBox={`0 0 ${barW} ${barH}`}
        aria-hidden="true"
      >
        <rect x={0} y={0} width={barW} height={barH} className={styles['track']} />
        <rect
          x={0}
          y={0}
          width={barW}
          height={barH}
          fill={color}
          className={styles['fill']}
          style={{ transform: `scaleX(${ratio})` }}
        />
        {recommended?.map((r, i) => {
          const x0 = fracOf(Math.min(r.from, r.to)) * barW
          const x1 = fracOf(Math.max(r.from, r.to)) * barW
          const h = Math.max(2, barH / 4)
          return (
            <rect
              key={i}
              x={x0}
              y={barH - h}
              width={Math.max(0, x1 - x0)}
              height={h}
              fill={r.color ?? RECOMMENDED_COLOR}
              data-recommended=""
            />
          )
        })}
        {setpoint !== undefined && (
          <rect
            x={Math.min(barW - 2, Math.max(0, fracOf(setpoint) * barW - 1))}
            y={0}
            width={2}
            height={barH}
            fill="var(--cascivo-color-foreground)"
            data-setpoint=""
          />
        )}
      </svg>
      <div className={styles['label']}>
        {label}
        {arrow}
      </div>
    </div>
  )
}
