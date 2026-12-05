'use client'
import { useSignals } from '@cascivo/core'
import { ChartFrame } from '../../core/chart-frame'
import { arcPath } from '../../engine/shape'
import { polarPoint } from '../../engine/polar'
import {
  RECOMMENDED_COLOR,
  TREND_TEXT,
  TrendArrow,
  type InstrumentRange,
  type InstrumentTrend,
} from '../../chrome/instrument'

export interface GaugeThreshold {
  /** Upper bound of this coloured zone (in value units). */
  upTo: number
  color: string
}

export interface GaugeProps {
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
  /** Coloured zones from `min` upward; the last should reach `max`. */
  thresholds?: readonly GaugeThreshold[]
  /** Target value, drawn as a marker across the band. */
  setpoint?: number
  /** Recommended ranges (in value units), drawn as a thin arc just outside the band. */
  recommended?: readonly InstrumentRange[]
  /** Direction the value is moving in, drawn as an arrow under the readout. */
  trend?: InstrumentTrend
  /** Unit suffix shown after the centre value. */
  unit?: string
  /**
   * Total sweep angle in degrees (270 = a speedometer arc).
   *
   * @defaultValue `270`
   * @see the component manifest
   */
  sweep?: number
  /**
   * Major tick count.
   *
   * @defaultValue `5`
   * @see the component manifest
   */
  ticks?: number
  title: string
  description?: string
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
  className?: string
  /**
   * Marks only — no ticks/labels. For micro/inline charts.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  plain?: boolean
}

const DEG = Math.PI / 180

export function Gauge({
  value,
  min = 0,
  max = 100,
  thresholds,
  setpoint,
  recommended,
  trend,
  unit = '',
  sweep = 270,
  ticks = 5,
  title,
  description,
  width: fixedWidth,
  height,
  className,
  plain,
}: GaugeProps) {
  useSignals()
  const resolvedHeight = height ?? 240
  const span = max - min || 1
  const clamped = Math.max(min, Math.min(max, value))
  const frac = (clamped - min) / span
  const sweepRad = sweep * DEG
  const startA = -sweepRad / 2
  const angleOf = (v: number) => startA + ((v - min) / span) * sweepRad
  const clampToRange = (v: number) => Math.max(min, Math.min(max, v))

  const fallback = (
    <table>
      <caption>{title}</caption>
      <tbody>
        <tr>
          <th>Value</th>
          <td>
            {value}
            {unit}
          </td>
        </tr>
        <tr>
          <th>Range</th>
          <td>
            {min}–{max}
          </td>
        </tr>
        {setpoint !== undefined && (
          <tr>
            <th>Setpoint</th>
            <td>
              {setpoint}
              {unit}
            </td>
          </tr>
        )}
        {recommended?.map((r, i) => (
          <tr key={i}>
            <th>Recommended</th>
            <td>
              {r.from}–{r.to}
            </td>
          </tr>
        ))}
        {trend && (
          <tr>
            <th>Trend</th>
            <td>{TREND_TEXT[trend]}</td>
          </tr>
        )}
      </tbody>
    </table>
  )

  return (
    <ChartFrame
      title={title}
      description={description}
      width={fixedWidth}
      height={resolvedHeight}
      fallback={fallback}
      className={className}
      plain={plain}
    >
      {({ width: w, height: h }) => {
        const cx = w / 2
        const cy = h / 2
        const outerR = Math.max(0, Math.min(w, h) / 2 - (plain ? 6 : 24))
        const bandW = Math.max(6, outerR * 0.18)
        const innerR = outerR - bandW
        const needleR = innerR - 4

        const zones =
          thresholds && thresholds.length > 0
            ? thresholds
            : [{ upTo: clamped, color: 'var(--cascivo-color-accent)' }]
        let prev = min

        const tickVals = Array.from({ length: ticks + 1 }, (_, i) => min + (span * i) / ticks)

        return (
          <g>
            {/* track */}
            <path
              d={arcPath(cx, cy, outerR, innerR, startA, startA + sweepRad)}
              fill="var(--cascivo-chart-grid)"
              fillOpacity={0.25}
              data-track=""
            />
            {/* coloured zones (or the single value arc when no thresholds) */}
            {zones.map((z, i) => {
              const a0 = angleOf(prev)
              const a1 = angleOf(Math.min(max, z.upTo))
              prev = z.upTo
              return (
                <path
                  key={i}
                  d={arcPath(cx, cy, outerR, innerR, a0, a1)}
                  fill={z.color}
                  data-zone=""
                />
              )
            })}
            {/* recommended ranges: a thin arc just outside the band */}
            {recommended?.map((r, i) => {
              const a0 = angleOf(clampToRange(Math.min(r.from, r.to)))
              const a1 = angleOf(clampToRange(Math.max(r.from, r.to)))
              if (a1 <= a0) return null
              return (
                <path
                  key={`rec-${i}`}
                  d={arcPath(cx, cy, outerR + 5, outerR + 2, a0, a1)}
                  fill={r.color ?? RECOMMENDED_COLOR}
                  data-recommended=""
                />
              )
            })}
            {/* setpoint marker across the band */}
            {setpoint !== undefined &&
              (() => {
                const a = angleOf(clampToRange(setpoint))
                const [x1, y1] = polarPoint(cx, cy, innerR - 3, a)
                const [x2, y2] = polarPoint(cx, cy, outerR + (plain ? 4 : 7), a)
                return (
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="var(--cascivo-color-accent)"
                    strokeWidth={3}
                    strokeLinecap="round"
                    data-setpoint=""
                  />
                )
              })()}
            {/* ticks + labels */}
            {!plain &&
              tickVals.map((tv, i) => {
                const a = angleOf(tv)
                const [x1, y1] = polarPoint(cx, cy, innerR - 2, a)
                const [x2, y2] = polarPoint(cx, cy, innerR - 8, a)
                const [lx, ly] = polarPoint(cx, cy, innerR - 18, a)
                return (
                  <g key={i}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="var(--cascivo-color-foreground-muted)"
                      strokeWidth={1}
                      data-tick=""
                    />
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize="0.625rem"
                      fill="var(--cascivo-color-foreground-muted)"
                    >
                      {Math.round(tv)}
                    </text>
                  </g>
                )
              })}
            {/* needle */}
            {(() => {
              const a = angleOf(clamped)
              const [nx, ny] = polarPoint(cx, cy, needleR, a)
              return (
                <line
                  x1={cx}
                  y1={cy}
                  x2={nx}
                  y2={ny}
                  stroke="var(--cascivo-color-foreground)"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  data-needle=""
                  data-frac={frac.toFixed(3)}
                />
              )
            })()}
            <circle
              cx={cx}
              cy={cy}
              r={Math.max(3, bandW * 0.25)}
              fill="var(--cascivo-color-foreground)"
            />
            {/* centre readout */}
            <text
              x={cx}
              y={cy + outerR * 0.5}
              textAnchor="middle"
              fontSize="1.25rem"
              fontWeight={600}
              fill="var(--cascivo-color-foreground)"
              data-readout=""
            >
              {value}
              {unit}
            </text>
            {trend && <TrendArrow trend={trend} x={cx} y={cy + outerR * 0.5 + 14} size={10} />}
          </g>
        )
      }}
    </ChartFrame>
  )
}
