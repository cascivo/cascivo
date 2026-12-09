'use client'
import { useSignal, useSignalEffect, useSignals } from '@cascivo/core'
import { formatNumber, t } from '@cascivo/i18n'
import { useRef } from 'react'
import { ChartFrame } from '../../core/chart-frame'
import { warnEpochMilliseconds, warnNonFinite } from '../../core/dev-warn'
import {
  DEFAULT_MARGINS,
  leftMarginForLabels,
  PLAIN_MARGINS,
  rightMarginForLabels,
  AXIS_CHAR_PX,
} from '../../core/use-chart'
import { getSyncGroup, releaseSyncGroup, type SyncGroup } from '../../core/sync'
import { Axis } from '../../chrome/axis'
import { GridLines } from '../../chrome/grid-lines'
import { Legend } from '../../chrome/legend'
import { renderAnnotations, type Annotation } from '../../chrome/reference'
import { DataLabel, resolveLabels, type LabelOptions } from '../../chrome/data-label'
import { Brush } from '../../chrome/brush'
import { DataZoom } from '../../chrome/data-zoom'
import type { ToolboxOptions } from '../../chrome/toolbox'
import { linearScale } from '../../engine/scale'
import { timeScale } from '../../engine/scale-time'
import { linePath, splitDefined } from '../../engine/shape'
import {
  decimate as decimatePoints,
  decimateIndices,
  type DecimateMethod,
  type Pt,
} from '../../engine/decimate'
import { chartMessages } from '../../core/messages'
import type { Point, Curve } from '../../engine/shape'
import type { ChartPoint, TooltipModel } from '../../core/data-point'
import type { ReactNode } from 'react'
import { extent, extentBy } from '../../engine/stats'

export interface DecimateOptions {
  method?: DecimateMethod
  threshold?: number
}

export interface LineChartSeries<Datum> {
  id: string
  label: string
  data: readonly Datum[]
  /**
   * Series colour. **Omit it** — the Nth series automatically takes `--cascivo-chart-N`,
   * eight distinct hues per theme in both light and dark, so a multi-series chart
   * differentiates itself with no configuration. Set this only to override the position,
   * e.g. to keep "errors" red wherever it lands in the array.
   */
  color?: string
  /** Which y-axis this series is measured against. Default 'left'. */
  axis?: 'left' | 'right'
  /**
   * Per-series Y accessor. Overrides the chart-level `y` for this series only —
   * use it to plot two series from one shared `data` row against different fields
   * (e.g. `y: (d) => d.requests` on one series, `y: (d) => d.errors` on another).
   * Defaults to the chart-level `y`.
   */
  y?: (d: Datum) => number
}

export interface LineChartProps<
  Datum = { x: number; y: number },
  XValue extends number | Date = number | Date,
> {
  series: readonly LineChartSeries<Datum>[]
  /**
   * X-value accessor. Its return type is inferred and threaded into `format`, so an `x` that
   * returns `Date` gives you `format: (value: Date) => string` with no `instanceof` guard.
   */
  x: (d: Datum) => XValue
  /**
   * Y-value accessor, applied to **every** series' data unless a series provides
   * its own `y`. There is one x-domain per chart, so `x` is chart-level only; to
   * plot multiple fields from one row, give each series its own `y`.
   */
  y: (d: Datum) => number
  /**
   * ⚠ **Not rendered as a visible heading.** This becomes the chart's accessible name
   * (the SVG `<caption>` / `aria-label`), which is why it is required — a chart with no
   * accessible name is unusable with a screen reader.
   *
   * For a visible heading, put a `CardTitle`/`Heading` above the chart. The prop name
   * promises a heading and an adopter wrote one, saw nothing, and ended up with a
   * redundant `CardTitle` on every chart anyway.
   *
   * It is NOT renamed to `ariaLabel` (the catalog's name for an invisible accessible name)
   * because an alias would have to make both optional, which drops the compile-time
   * guarantee that every chart has an accessible name. The requirement is worth more than
   * the naming consistency; this warning is the compensation.
   */
  title: string
  description?: string
  /**
   * Line interpolation curve
   *
   * @defaultValue `monotone`
   * @see the component manifest
   */
  curve?: Curve
  width?: number
  /**
   * SVG height in px
   *
   * @defaultValue `300`
   * @see the component manifest
   */
  height?: number
  /**
   * Approximate number of X-axis ticks
   *
   * @defaultValue `5`
   * @see the component manifest
   */
  xTicks?: number
  /**
   * Approximate number of Y-axis ticks
   *
   * @defaultValue `5`
   * @see the component manifest
   */
  yTicks?: number
  /**
   * Format each X-axis tick label. Receives the datum's raw `x` value — a number, a
   * string, or a `Date`, whichever the series carries.
   *
   * Without it a numeric x renders raw: a `Date.now()`-scale value (the natural shape for
   * a time series) renders as `1,785,217,000,000`. Passing `Date` objects instead switches
   * the axis to a time scale, but that format is fixed, so every bucket narrower than a day
   * collapses to the same label — worse than the epoch number, which at least differed
   * between buckets. This threads through `Axis`'s existing `format`, mirroring what
   * `secondAxis.format` already offers on the right (2026-07-28 report C16).
   *
   * ```tsx
   * <LineChart
   *   series={series}
   *   format={(x) => new Date(Number(x)).toLocaleTimeString([], { timeStyle: 'short' })}
   * />
   * ```
   */
  format?: (value: XValue) => string
  legend?: boolean
  tooltip?: boolean
  formatTooltip?: (datum: Datum, series: LineChartSeries<Datum>) => string
  className?: string
  /**
   * Marks only — no axes, grid lines, or legend. For micro/inline charts.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  plain?: boolean
  /** Reference lines, shaded bands, and markers drawn over the plot (target/threshold annotations). */
  annotations?: readonly Annotation[]
  /** Print each point's value as a label above the mark. */
  labels?: LabelOptions
  /**
   * Bridge non-finite y gaps instead of breaking the line at them.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  connectNulls?: boolean
  /** Fired when a point is clicked or activated (Enter/Space) — for drill-down. */
  onSelect?: (point: ChartPoint) => void
  /**
   * Show a keyboard-operable Brush below the plot to subset (zoom) the series to a window.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  brush?: boolean
  /**
   * Show a DataZoom slider below the plot — a Brush whose body also pans the window.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  dataZoom?: boolean
  /**
   * Enable in-plot wheel/drag/keyboard zoom-pan (+/-/0) over the series index window, with a
   * reset control and re-ticked axes.
   *
   * @defaultValue `false`
   * @see the component manifest
   */
  zoom?: boolean
  /** Connect this chart to others sharing the same id — they mirror zoom window + hovered x. */
  syncId?: string
  /**
   * Tooltip trigger — item (nearest point) or axis (a crosshair + a shared tooltip listing
   * every series at the hovered x).
   *
   * @defaultValue `item`
   * @see the component manifest
   */
  tooltipMode?: 'item' | 'axis'
  /** Add a right-hand y-axis for series with `axis: 'right'` (e.g. bandwidth vs requests/sec). */
  secondAxis?: { label?: string; format?: (value: number) => string }
  /**
   * Downsample dense series before drawing (LTTB/min-max). The fallback table lists the
   * same kept points, with an "N of M points" caption.
   */
  decimate?: boolean | DecimateOptions
  /** Render a toolbox (PNG/SVG export, data-view toggle, restore). `true` enables all tools. */
  toolbox?: boolean | ToolboxOptions
  /** Tune the reduced-motion-gated transitions: `false` disables; an object sets duration/easing/properties. */
  transition?: boolean | { duration?: number; easing?: string; properties?: string[] }
  /** Render custom SVG behind the marks (watermark/region) — a lightweight extension seam. */
  onBeforeDraw?: (ctx: { width: number; height: number }) => ReactNode
  /** Render custom SVG over the marks (overlay/extra series) — a lightweight extension seam. */
  onAfterDraw?: (ctx: { width: number; height: number }) => ReactNode
}

const COLORS = Array.from({ length: 8 }, (_, i) => `var(--cascivo-chart-${i + 1})`)

/** y-domain anchored at 0, like the single-axis default. */
function yDomain(ys: readonly number[]): [number, number] {
  const [lo, hi] = extent(ys)
  return [Math.min(0, lo), hi]
}

/**
 * Row indices the fallback table lists when decimation is on: the union of the points each
 * series keeps (a series that fits the threshold keeps all of them), in x order. Without it
 * the hidden table mounted every row whatever the plot drew: 10k points were 30k nodes and
 * 100k points took 2.2s to mount. `null` when no series is dense, so every row is listed.
 * Decimating in data space keeps the plot's points: LTTB's triangle areas and min-max's
 * extremes are unchanged by the per-axis linear map to pixels.
 */
function decimatedRows<Datum>(
  series: readonly LineChartSeries<Datum>[],
  x: (d: Datum) => number | Date,
  yFor: (s: LineChartSeries<Datum>) => (d: Datum) => number,
  conf: { method: DecimateMethod; threshold: number },
  len: number,
): number[] | null {
  if (!series.some((s) => s.data.length > conf.threshold)) return null
  const keep = new Set<number>()
  for (const s of series) {
    if (s.data.length <= conf.threshold) {
      for (let i = 0; i < s.data.length; i++) keep.add(i)
      continue
    }
    const pts: Pt[] = []
    const at: number[] = []
    const yOf = yFor(s)
    s.data.forEach((d, i) => {
      const yv = yOf(d)
      if (!Number.isFinite(yv)) return
      const xv = x(d)
      pts.push([xv instanceof Date ? xv.getTime() : xv, yv])
      at.push(i)
    })
    for (const k of decimateIndices(pts, conf.threshold, conf.method)) keep.add(at[k]!)
  }
  const rows = [...keep].filter((i) => i < len).sort((a, b) => a - b)
  return rows.length < len ? rows : null
}

/** x-domain in epoch ms (dates) or raw numbers, in one pass over the values. */
function xExtent(xs: readonly (number | Date)[]): [number, number] {
  return extentBy(xs, (v) => (v instanceof Date ? v.getTime() : v))
}

export function LineChart<
  Datum = { x: number; y: number },
  XValue extends number | Date = number | Date,
>({
  series: rawSeries,
  x: xProp,
  y,
  title,
  description,
  curve = 'monotone',
  width: fixedWidth,
  height,
  xTicks = 5,
  yTicks = 5,
  format: xFormat,
  legend,
  tooltip,
  formatTooltip,
  className,
  plain,
  annotations,
  labels,
  connectNulls,
  onSelect,
  brush,
  dataZoom,
  zoom,
  syncId,
  tooltipMode,
  secondAxis,
  decimate,
  toolbox,
  transition,
  onBeforeDraw,
  onAfterDraw,
}: LineChartProps<Datum, XValue>) {
  /*
   * `x` is generic on the PROPS so `format` can infer its parameter type, but every
   * internal consumer below (domain building, scale selection, the epoch warning) works on
   * the open `number | Date` union — narrowing a `T extends number | Date` is not the same
   * thing to the compiler. Widen once, here, and the generic stays a purely public concern.
   */
  const x: (d: Datum) => number | Date = xProp
  useSignals()
  const hidden = useSignal(new Set<string>())
  const resolvedLabels = plain ? null : resolveLabels(labels)
  const decConf =
    decimate === true
      ? { method: 'lttb' as DecimateMethod, threshold: 1000 }
      : decimate
        ? { method: decimate.method ?? 'lttb', threshold: decimate.threshold ?? 1000 }
        : null

  // Index window — when any zoom affordance is on, the plot renders only this range.
  const fullLen = rawSeries.reduce((m, s) => Math.max(m, s.data.length), 0)
  const windowed = (brush || dataZoom || zoom || syncId !== undefined) && fullLen > 0
  const win = useSignal<[number, number]>([0, Math.max(0, fullLen - 1)])

  // Connect: mirror this chart's window to/from the shared sync group (no feedback loop).
  const syncRef = useRef<SyncGroup | null>(null)
  if (syncId && !syncRef.current) syncRef.current = getSyncGroup(syncId)
  useSignalEffect(() => () => {
    if (syncId) releaseSyncGroup(syncId)
  })
  useSignalEffect(() => {
    const g = syncRef.current
    if (!g) return
    const shared = g.window.value
    const local = win.peek()
    if (shared && (shared[0] !== local[0] || shared[1] !== local[1])) win.value = shared
  })
  useSignalEffect(() => {
    const g = syncRef.current
    if (!g) return
    const local = win.value
    const shared = g.window.peek()
    if (!shared || shared[0] !== local[0] || shared[1] !== local[1]) g.window.value = local
  })

  const series = windowed
    ? rawSeries.map((s) => ({ ...s, data: s.data.slice(win.value[0], win.value[1] + 1) }))
    : rawSeries

  // A right y-axis is added only when a series opts in; otherwise the layout and
  // scales are byte-identical to the single-axis default.
  const hasRight = !plain && series.some((s) => s.axis === 'right')
  const resolvedHeight = height ?? (plain ? 48 : 300)
  const showLegend = plain ? false : (legend ?? series.length > 1)

  // Per-series Y accessor: a series may override the chart-level `y` (e.g. to plot
  // a different field from a shared data row). Falls back to the chart-level `y`.
  const yFor = (s: LineChartSeries<Datum>) => s.y ?? y

  const allX = series.flatMap((s) => s.data.map((d) => x(d)))
  // Drop non-finite y (gaps) so the domain isn't poisoned by NaN.
  const finiteY = (subset: readonly LineChartSeries<Datum>[]) =>
    subset.flatMap((s) => s.data.map((d) => yFor(s)(d))).filter((v) => Number.isFinite(v))
  const leftY = finiteY(hasRight ? series.filter((s) => s.axis !== 'right') : series)
  const rightY = hasRight ? finiteY(series.filter((s) => s.axis === 'right')) : []
  warnNonFinite('LineChart', () => series.flatMap((s) => s.data.map((d) => yFor(s)(d))))
  const hasData = allX.length > 0

  // Size the left margin to the widest left y-axis tick label so wide values
  // (e.g. "40,000") aren't clipped at the SVG's origin.
  const leftAxisLabels = linearScale(yDomain(leftY), [0, 1])
    .ticks(yTicks)
    .map((v) => v.toLocaleString())
  const usesDate = hasData && allX[0] instanceof Date
  warnEpochMilliseconds('LineChart', allX[0], xFormat !== undefined)

  // A right axis renders its labels OUTSIDE the plot, and the final bottom label is
  // centred on the plot's right edge so half of it overhangs ("7/26/2026" → "7/26/202").
  // The fixed 60px reserved before covered neither reliably.
  const rightAxisLabels = hasRight
    ? linearScale(yDomain(rightY), [0, 1])
        .ticks(yTicks)
        .map((v) => (secondAxis?.format ? secondAxis.format(v) : v.toLocaleString()))
    : []
  // One pass over x serves the axis labels, the tooltip and the plot (epoch ms for dates).
  const [xMin, xMax] = xExtent(allX)
  const bottomAxisLabels = !hasData
    ? []
    : usesDate
      ? timeScale([new Date(xMin), new Date(xMax)], [0, 1])
          .ticks(xTicks)
          .map((d) => d.toLocaleDateString())
      : linearScale([xMin, xMax], [0, 1])
          .ticks(xTicks)
          .map((v) => v.toLocaleString())
  const margins = plain
    ? PLAIN_MARGINS
    : {
        ...DEFAULT_MARGINS,
        left: leftMarginForLabels(leftAxisLabels, plain),
        right: rightMarginForLabels({
          rightAxisLabels,
          bottomAxisLabels,
          rightAxisTitle: secondAxis?.label !== undefined && secondAxis.label !== '',
          plain,
        }),
      }

  const tableLen = series[0]?.data.length ?? 0
  const tableRows = decConf ? decimatedRows(series, x, yFor, decConf, tableLen) : null
  const fallback = (
    <table>
      <caption>
        {tableRows
          ? `${title} (${t(chartMessages.decimatedRows, {
              shown: formatNumber(tableRows.length),
              total: formatNumber(tableLen),
            })})`
          : title}
      </caption>
      <thead>
        <tr>
          <th>X</th>
          {series.map((s) => (
            <th key={s.id}>{s.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(tableRows ?? (series[0]?.data ?? []).map((_, i) => i)).map((i) => (
          <tr key={i}>
            <td>{String(series[0] ? x(series[0].data[i]!) : '')}</td>
            {series.map((s) => (
              <td key={s.id}>{s.data[i] != null ? yFor(s)(s.data[i]!) : ''}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )

  /** Build tooltip model using the chart's resolved pixel dimensions. */
  const buildTooltip = ({
    width: w,
    height: h,
  }: {
    width: number
    height: number
  }): TooltipModel | undefined => {
    if (tooltip === false || !hasData) return undefined

    const innerW = w - margins.left - margins.right
    const innerH = h - margins.top - margins.bottom

    const xScale = usesDate
      ? timeScale([new Date(xMin), new Date(xMax)], [0, innerW])
      : linearScale([xMin, xMax], [0, innerW])
    const yScale = linearScale(yDomain(leftY), [innerH, 0])
    const yScaleRight = hasRight ? linearScale(yDomain(rightY), [innerH, 0]) : yScale
    const yOf = (s: LineChartSeries<Datum>) => (s.axis === 'right' ? yScaleRight : yScale)

    const xPosOf = (xv: number | Date): number =>
      usesDate
        ? (xScale as ReturnType<typeof timeScale>).map(xv as Date)
        : (xScale as ReturnType<typeof linearScale>).map(xv as number)

    // Axis mode — one focusable point per x index, carrying every series' value
    // as segments, with a crosshair + shared (multi-series) tooltip.
    if (tooltipMode === 'axis') {
      const len = series.reduce((m, s) => Math.max(m, s.data.length), 0)
      const axisPoints: ChartPoint[] = []
      for (let i = 0; i < len; i++) {
        const segments: { label: string; value: number; color?: string }[] = []
        let cxSum = 0
        let cnt = 0
        let cyTop = Infinity
        let labelX = ''
        series.forEach((s, si) => {
          if (hidden.value.has(s.id)) return
          const d = s.data[i]
          if (d === undefined) return
          const yv = yFor(s)(d)
          if (!Number.isFinite(yv)) return
          const xv = x(d)
          cxSum += xPosOf(xv)
          cnt++
          cyTop = Math.min(cyTop, yOf(s).map(yv))
          labelX = xv instanceof Date ? xv.toLocaleDateString() : String(xv)
          segments.push({
            label: s.label,
            value: yv,
            color: s.color ?? COLORS[si % COLORS.length]!,
          })
        })
        if (cnt === 0) continue
        axisPoints.push({
          id: `x-${i}`,
          cx: margins.left + cxSum / cnt,
          cy: margins.top + (cyTop === Infinity ? 0 : cyTop),
          label: labelX,
          value: labelX,
          segments,
        })
      }
      const format = (p: ChartPoint): string =>
        `${p.label}: ${(p.segments ?? []).map((s) => `${s.label} ${s.value}`).join(', ')}`
      return { points: axisPoints, mode: 'axis', format }
    }

    const points: ChartPoint[] = series.flatMap((s) => {
      if (hidden.value.has(s.id)) return []
      return s.data.flatMap((d, i) => {
        const yv = yFor(s)(d)
        if (!Number.isFinite(yv)) return [] // gap — no focusable point
        const xv = x(d)
        const xPos = usesDate
          ? (xScale as ReturnType<typeof timeScale>).map(xv as Date)
          : (xScale as ReturnType<typeof linearScale>).map(xv as number)
        const yPos = yOf(s).map(yv)
        const label = xv instanceof Date ? xv.toLocaleDateString() : String(xv)
        return {
          id: `${s.id}-${i}`,
          cx: margins.left + xPos,
          cy: margins.top + yPos,
          label,
          value: yFor(s)(d),
          seriesId: s.id,
        } satisfies ChartPoint
      })
    })

    if (!formatTooltip) return { points }

    const format = (p: ChartPoint): string => {
      const s = series.find((sv) => sv.id === p.seriesId)
      const dIdx = parseInt(p.id.split('-').pop() ?? '0', 10)
      if (s && s.data[dIdx] !== undefined) {
        return formatTooltip(s.data[dIdx]!, s)
      }
      return `${p.label}: ${p.value}`
    }

    return { points, format }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <ChartFrame
        title={title}
        description={description}
        width={fixedWidth}
        height={resolvedHeight}
        fallback={fallback}
        className={className}
        data-state={hasData ? undefined : 'empty'}
        plain={plain}
        tooltip={tooltip !== false && hasData ? buildTooltip : undefined}
        onSelect={onSelect}
        zoom={zoom && fullLen > 1 ? { window: win, count: fullLen } : undefined}
        toolbox={toolbox}
        onRestore={
          windowed
            ? () => {
                win.value = [0, Math.max(0, fullLen - 1)]
              }
            : undefined
        }
        transition={transition}
        onBeforeDraw={onBeforeDraw}
        onAfterDraw={onAfterDraw}
      >
        {({ width: w, height: h }) => {
          const innerW = w - margins.left - margins.right
          const innerH = h - margins.top - margins.bottom

          const xScale = usesDate
            ? timeScale([new Date(xMin), new Date(xMax)], [0, innerW])
            : linearScale([xMin, xMax], [0, innerW])
          const yScale = linearScale(yDomain(leftY), [innerH, 0])
          const yScaleRight = hasRight ? linearScale(yDomain(rightY), [innerH, 0]) : yScale

          return (
            <g>
              <g transform={`translate(${margins.left},${margins.top})`}>
                {!plain && (
                  <GridLines scale={yScale} orientation="y" length={innerW} tickCount={yTicks} />
                )}
                {!plain &&
                  renderAnnotations(annotations, {
                    xScale: xScale as { map: (v: never) => number | undefined },
                    yScale,
                    innerW,
                    innerH,
                  })}
                {series.map((s, i) => {
                  if (hidden.value.has(s.id)) return null
                  const color = s.color ?? COLORS[i % COLORS.length]!
                  const ys = s.axis === 'right' ? yScaleRight : yScale
                  const xPos = (xv: number | Date) =>
                    usesDate
                      ? (xScale as ReturnType<typeof timeScale>).map(xv as Date)
                      : (xScale as ReturnType<typeof linearScale>).map(xv as number)

                  // Dense series: downsample the finite points into a single crisp path.
                  if (decConf && s.data.length > decConf.threshold) {
                    const finite: Pt[] = []
                    for (const d of s.data) {
                      const yv = yFor(s)(d)
                      if (Number.isFinite(yv)) finite.push([xPos(x(d)), ys.map(yv)])
                    }
                    const dec = decimatePoints(finite, decConf.threshold, decConf.method)
                    return (
                      <path
                        key={s.id}
                        d={linePath(
                          dec.map((p) => [p[0], p[1]] as Point),
                          curve,
                        )}
                        fill="none"
                        stroke={color}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        data-series={s.id}
                      />
                    )
                  }

                  // null marks a gap (missing / non-finite y) so the line breaks there.
                  const rawPts: (Point | null)[] = s.data.map((d) => {
                    const yv = yFor(s)(d)
                    if (!Number.isFinite(yv)) return null
                    return [xPos(x(d)), ys.map(yv)] as Point
                  })
                  const runs = splitDefined(rawPts, connectNulls)
                  return (
                    <g key={s.id}>
                      {runs.map((run, ri) => (
                        <path
                          key={ri}
                          d={linePath(run, curve)}
                          fill="none"
                          stroke={color}
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          data-series={s.id}
                        />
                      ))}
                      {resolvedLabels &&
                        s.data.map((d, di) => {
                          const p = rawPts[di]
                          if (!p) return null
                          return (
                            <DataLabel
                              key={di}
                              x={p[0]}
                              y={p[1] - 8}
                              text={resolvedLabels.format(yFor(s)(d))}
                            />
                          )
                        })}
                    </g>
                  )
                })}
                {!plain && (
                  <>
                    <Axis
                      scale={xScale}
                      orientation="x"
                      length={innerW}
                      tickCount={xTicks}
                      transform={`translate(0,${innerH})`}
                      {...(xFormat
                        ? {
                            /* `Axis.format` is the untyped, chart-agnostic signature; every
                               value it passes here comes from this chart's own `x` accessor,
                               so it is an `XValue` by construction. The cast is the whole
                               cost of letting the consumer write `(v: Date) => …` instead of
                               re-narrowing a union the chart already resolved. */
                            format: (v: number | string | Date) => xFormat(v as XValue),
                          }
                        : {})}
                    />
                    <Axis scale={yScale} orientation="y" length={innerH} tickCount={yTicks} />
                    {hasRight && (
                      <Axis
                        scale={yScaleRight}
                        orientation="y-right"
                        length={innerH}
                        tickCount={yTicks}
                        transform={`translate(${innerW},0)`}
                        {...(secondAxis?.format
                          ? { format: (v: number | string | Date) => secondAxis.format!(Number(v)) }
                          : {})}
                        {...(secondAxis?.label !== undefined && secondAxis.label !== ''
                          ? {
                              title: secondAxis.label,
                              // Clear the widest tick label: they start 8px out from the
                              // axis line and run outward.
                              titleOffset:
                                8 +
                                Math.ceil(
                                  rightAxisLabels.reduce((m, l) => Math.max(m, l.length), 0) *
                                    AXIS_CHAR_PX,
                                ) +
                                10,
                            }
                          : {})}
                      />
                    )}
                  </>
                )}
              </g>
            </g>
          )
        }}
      </ChartFrame>
      {brush && !dataZoom && fullLen > 1 && (
        <Brush count={fullLen} window={win} label="Time range" />
      )}
      {dataZoom && fullLen > 1 && <DataZoom count={fullLen} window={win} label="Time range" />}
      {showLegend && (
        <Legend
          series={series.map((s, i) => ({
            id: s.id,
            label: s.label,
            color: s.color ?? COLORS[i % COLORS.length]!,
          }))}
          hidden={hidden}
        />
      )}
    </div>
  )
}
