'use client'
import { useSignals } from '@cascivo/core'
import { ChartFrame } from '../../core/chart-frame'
import { linearScale } from '../../engine/scale'
import type { TooltipModel } from '../../core/data-point'
import {
  RECOMMENDED_COLOR,
  TREND_TEXT,
  TrendArrow,
  type InstrumentRange,
  type InstrumentTrend,
} from '../../chrome/instrument'

export interface BulletProps {
  value: number
  target: number
  ranges: number[]
  label: string
  /** Recommended ranges (value units), drawn as a thin strip along the bottom edge. */
  recommended?: readonly InstrumentRange[]
  /** Direction the value is moving in, shown as an arrow beside the label. */
  trend?: InstrumentTrend
  /**
   * Minimum allowed value.
   *
   * @defaultValue `0`
   * @see the component manifest
   */
  min?: number
  max?: number
  /**
   * SVG width in px. **This chart is fixed-width by default** — it is a compact, inline
   * chart meant to sit in a table cell or beside a label, so omitting `width` gives you
   * 300px rather than a container-filling chart. Pass a number to change it. The
   * catalogue-wide "omit for a responsive chart" note does not apply to this chart.
   *
   * @defaultValue `300`
   * @see the component manifest
   */
  width?: number
  height?: number
  className?: string
}

// Mixed from the theme's foreground rather than fixed grey primitives, which stay light on a
// dark theme's surface and read as glare.
const RANGE_COLORS = [
  'color-mix(in oklab, var(--cascivo-color-foreground) 8%, transparent)',
  'color-mix(in oklab, var(--cascivo-color-foreground) 16%, transparent)',
  'color-mix(in oklab, var(--cascivo-color-foreground) 26%, transparent)',
]

export function Bullet({
  value,
  target,
  ranges,
  label,
  recommended,
  trend,
  min = 0,
  max,
  width = 300,
  height = 40,
  className,
}: BulletProps) {
  useSignals()

  const sortedRanges = [...ranges].sort((a, b) => a - b)
  const domainMax =
    max ?? sortedRanges[sortedRanges.length - 1] ?? (Math.max(value, target) * 1.2 || 1)
  const scale = linearScale([min, domainMax], [0, width])

  const barH = height * 0.35
  const barY = (height - barH) / 2
  const targetH = height * 0.7
  const targetY = (height - targetH) / 2

  const buildTooltip = (): TooltipModel => ({
    points: [
      {
        id: 'measure',
        cx: scale.map(value),
        cy: height / 2,
        label,
        value,
      },
    ],
  })

  return (
    <figure
      className={className}
      aria-label={`${label}: value ${value}, target ${target}${trend ? `, ${TREND_TEXT[trend]}` : ''}`}
      style={{ margin: 0 }}
    >
      <ChartFrame
        title={`${label} bullet chart`}
        width={width}
        height={height}
        plain
        tooltip={buildTooltip()}
      >
        {() => (
          <>
            {/* Range bands */}
            {sortedRanges.map((r, i) => {
              const prev = i === 0 ? min : (sortedRanges[i - 1] ?? min)
              const bandW = scale.map(r) - scale.map(prev)
              return (
                <rect
                  key={i}
                  x={scale.map(prev)}
                  y={0}
                  width={Math.max(0, bandW)}
                  height={height}
                  fill={RANGE_COLORS[i % RANGE_COLORS.length]}
                />
              )
            })}
            {/* Recommended ranges */}
            {recommended?.map((r, i) => {
              const x0 = scale.map(Math.max(min, Math.min(r.from, r.to)))
              const x1 = scale.map(Math.min(domainMax, Math.max(r.from, r.to)))
              return (
                <rect
                  key={`rec-${i}`}
                  x={x0}
                  y={height - Math.max(2, height * 0.1)}
                  width={Math.max(0, x1 - x0)}
                  height={Math.max(2, height * 0.1)}
                  fill={r.color ?? RECOMMENDED_COLOR}
                  data-recommended=""
                />
              )
            })}
            {/* Measure bar */}
            <rect
              x={scale.map(min)}
              y={barY}
              width={Math.max(0, scale.map(value) - scale.map(min))}
              height={barH}
              fill="var(--cascivo-chart-1)"
            />
            {/* Target tick */}
            <line
              x1={scale.map(target)}
              y1={targetY}
              x2={scale.map(target)}
              y2={targetY + targetH}
              stroke="var(--cascivo-color-text)"
              strokeWidth={2.5}
            />
          </>
        )}
      </ChartFrame>
      <figcaption style={{ fontSize: 12 }}>
        {label}
        {trend && (
          <svg
            width={10}
            height={10}
            viewBox="0 0 10 10"
            aria-hidden="true"
            style={{ marginInlineStart: 4 }}
          >
            <TrendArrow trend={trend} x={5} y={5} size={8} />
          </svg>
        )}
      </figcaption>
    </figure>
  )
}
