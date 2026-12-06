'use client'
import { useEffectPropSignal, useSignal, useSignalEffect, useSignals } from '@cascivo/core'
import { ChartFrame } from '../../core/chart-frame'
import { arcPath, quantize } from '../../engine/shape'
import {
  dialPoint,
  dialTicks,
  normalizeDegrees,
  shortestAngleDelta,
  toRadians,
  unwrapAngle,
} from '../../engine/dial'
import { formatHeading, RECOMMENDED_COLOR, type InstrumentRange } from '../../chrome/instrument'
import styles from './compass-rose.module.css'

/** Text the compass renders: cardinal letters and the accessible table's headings. */
export interface CompassRoseLabels {
  north: string
  east: string
  south: string
  west: string
  heading: string
  setpoint: string
  deviation: string
  recommended: string
}

const DEFAULT_LABELS: CompassRoseLabels = {
  north: 'N',
  east: 'E',
  south: 'S',
  west: 'W',
  heading: 'Heading',
  setpoint: 'Setpoint',
  deviation: 'Deviation',
  recommended: 'Recommended',
}

export interface CompassRoseProps {
  /** Heading in degrees (any number; it is read modulo 360). */
  value: number
  /** Target heading in degrees, drawn as a notch on the card. */
  setpoint?: number
  /** Recommended heading sectors in degrees; `to < from` wraps through north. */
  recommended?: readonly InstrumentRange[]
  /**
   * `heading-up` turns the card under a fixed lubber line; `north-up` keeps north on top and
   * turns a heading pointer.
   *
   * @defaultValue `heading-up`
   * @see the component manifest
   */
  orientation?: 'heading-up' | 'north-up'
  /**
   * Degrees between labelled ticks.
   *
   * @defaultValue `30`
   * @see the component manifest
   */
  majorStep?: number
  /**
   * Degrees between minor ticks.
   *
   * @defaultValue `10`
   * @see the component manifest
   */
  minorStep?: number
  /** Override the cardinal letters and table headings (for localisation). */
  labels?: Partial<CompassRoseLabels>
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
   * Marks only — no tick labels or readout. For micro/inline charts.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  plain?: boolean
}

/** Draw a sector band from `from` to `to` degrees (clockwise, wrapping through north). */
function sectorPath(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  from: number,
  to: number,
) {
  const start = normalizeDegrees(from)
  let span = normalizeDegrees(to) - start
  if (span <= 0) span += 360
  return arcPath(cx, cy, outer, inner, toRadians(start), toRadians(start + span))
}

export function CompassRose({
  value,
  setpoint,
  recommended,
  orientation = 'heading-up',
  majorStep = 30,
  minorStep = 10,
  labels: labelOverrides,
  title,
  description,
  width: fixedWidth,
  height,
  className,
  plain = false,
}: CompassRoseProps) {
  useSignals()
  const labels = { ...DEFAULT_LABELS, ...labelOverrides }
  const heading = normalizeDegrees(value)

  // The rendered rotation is unwrapped so a CSS transition from 359° to 1° turns 2° through
  // north. It starts at the prop (identical SSR and first client render) and follows it in an
  // effect, never during render.
  const headingProp = useEffectPropSignal(heading)
  const rotation = useSignal(heading)
  useSignalEffect(() => {
    const next = headingProp.value
    const prev = rotation.peek()
    if (normalizeDegrees(prev) !== next) rotation.value = unwrapAngle(prev, next)
  })

  const cardinals: Record<number, string> = {
    0: labels.north,
    90: labels.east,
    180: labels.south,
    270: labels.west,
  }
  const deviation = setpoint === undefined ? undefined : shortestAngleDelta(setpoint, heading)

  const fallback = (
    <table>
      <caption>{title}</caption>
      <tbody>
        <tr>
          <th>{labels.heading}</th>
          <td>{formatHeading(heading)}°</td>
        </tr>
        {setpoint !== undefined && (
          <tr>
            <th>{labels.setpoint}</th>
            <td>{formatHeading(setpoint)}°</td>
          </tr>
        )}
        {deviation !== undefined && (
          <tr>
            <th>{labels.deviation}</th>
            <td>
              {deviation > 0 ? '+' : ''}
              {Math.round(deviation)}°
            </td>
          </tr>
        )}
        {recommended?.map((r, i) => (
          <tr key={i}>
            <th>{labels.recommended}</th>
            <td>
              {formatHeading(r.from)}°–{formatHeading(r.to)}°
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )

  return (
    <ChartFrame
      title={title}
      description={description}
      width={fixedWidth}
      height={height ?? 240}
      fallback={fallback}
      className={className}
      plain={plain}
    >
      {({ width: w, height: h }) => {
        const cx = quantize(w / 2)
        const cy = quantize(h / 2)
        const outerR = Math.max(0, Math.min(w, h) / 2 - (plain ? 6 : 14))
        const majorLen = Math.max(4, outerR * 0.1)
        const labelR = outerR - majorLen - 10
        const bandW = Math.max(3, outerR * 0.06)
        const ticks = dialTicks({
          min: 0,
          max: 360,
          majorStep,
          minorStep,
          radius: labelR,
          minLabelGap: 22,
        })
        const rot = quantize(rotation.value)
        const origin = `${cx}px ${cy}px`
        const card = orientation === 'heading-up' ? -rot : 0
        const pointer = orientation === 'heading-up' ? 0 : rot

        return (
          <g>
            <circle
              cx={cx}
              cy={cy}
              r={outerR}
              fill="var(--cascivo-color-surface)"
              stroke="var(--cascivo-chart-grid)"
              data-bezel=""
            />
            <g
              className={styles['rotor']}
              style={{ transform: `rotate(${card}deg)`, transformOrigin: origin }}
              data-card=""
              data-rotation={card}
            >
              {recommended?.map((r, i) => (
                <path
                  key={i}
                  d={sectorPath(cx, cy, outerR, outerR - bandW, r.from, r.to)}
                  fill={r.color ?? RECOMMENDED_COLOR}
                  fillOpacity={0.6}
                  data-recommended=""
                />
              ))}
              {ticks.map((t) => {
                const len = t.major ? majorLen : majorLen / 2
                const [x1, y1] = dialPoint(cx, cy, outerR, t.angle)
                const [x2, y2] = dialPoint(cx, cy, outerR - len, t.angle)
                return (
                  <line
                    key={t.value}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="var(--cascivo-color-foreground-muted)"
                    strokeWidth={t.major ? 1.5 : 1}
                    data-tick={t.major ? 'major' : 'minor'}
                  />
                )
              })}
              {!plain &&
                ticks
                  .filter((t) => t.label)
                  .map((t) => {
                    const [lx, ly] = dialPoint(cx, cy, labelR, t.angle)
                    const cardinal = cardinals[t.value]
                    return (
                      <text
                        key={t.value}
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={cardinal ? '0.75rem' : '0.625rem'}
                        fontWeight={cardinal ? 600 : 400}
                        fill={
                          cardinal
                            ? 'var(--cascivo-color-foreground)'
                            : 'var(--cascivo-color-foreground-muted)'
                        }
                        transform={`rotate(${t.angle} ${lx} ${ly})`}
                        data-label=""
                      >
                        {cardinal ?? String(t.value)}
                      </text>
                    )
                  })}
              {setpoint !== undefined &&
                (() => {
                  const s = normalizeDegrees(setpoint)
                  const [tx, ty] = dialPoint(cx, cy, outerR - majorLen * 1.6, s)
                  const [ax, ay] = dialPoint(cx, cy, outerR, s - 4)
                  const [bx, by] = dialPoint(cx, cy, outerR, s + 4)
                  return (
                    <path
                      d={`M${ax},${ay}L${tx},${ty}L${bx},${by}Z`}
                      fill="var(--cascivo-color-accent)"
                      data-setpoint=""
                    />
                  )
                })()}
            </g>
            {/* Lubber line (heading-up) or heading pointer (north-up): drawn at 0°, turned. */}
            <g
              className={styles['rotor']}
              style={{ transform: `rotate(${pointer}deg)`, transformOrigin: origin }}
              data-lubber=""
              data-rotation={pointer}
            >
              <line
                x1={cx}
                y1={quantize(cy - outerR - 6)}
                x2={cx}
                y2={quantize(cy - outerR + majorLen * 1.8)}
                stroke="var(--cascivo-color-foreground)"
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            </g>
            {!plain && (
              <text
                x={cx}
                y={cy}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="1.25rem"
                fontWeight={600}
                fill="var(--cascivo-color-foreground)"
                data-readout=""
              >
                {formatHeading(heading)}°
              </text>
            )}
          </g>
        )
      }}
    </ChartFrame>
  )
}
