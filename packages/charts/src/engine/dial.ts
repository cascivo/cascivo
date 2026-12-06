/**
 * Pure dial geometry for instrument charts (compass, gauge, rate-of-turn …).
 *
 * Everything here works in DEGREES, because instrument values (headings, bearings,
 * sweep angles) are specified in degrees; `polarPoint`/`arcPath` take radians and these
 * helpers convert at the edge. The angle convention is the one `polarPoint` uses: 0 points
 * up (north) and angles grow clockwise.
 *
 * No DOM, no randomness, no clock: every function is deterministic and safe to call
 * during SSR. Coordinates are quantized (via `polarPoint`/`quantize`) so server and client
 * emit identical strings.
 */
import { polarPoint } from './polar'
import { quantize } from './shape'

const RAD = Math.PI / 180

/** Degrees → radians. */
export function toRadians(degrees: number): number {
  return degrees * RAD
}

/** Radians → degrees. */
export function toDegrees(radians: number): number {
  return radians / RAD
}

/** Wrap any angle into `[0, 360)` — `-90` → `270`, `370` → `10`, `360` → `0`. */
export function normalizeDegrees(degrees: number): number {
  const r = degrees % 360
  // `+ 0` turns `-0` into `0` so callers never see a signed zero.
  return (r < 0 ? r + 360 : r) + 0
}

/**
 * The signed shortest rotation from `from` to `to`, in `(-180, 180]` degrees.
 * `359 → 1` is `+2` (through north), not `-358`. Use it to animate a rotating card or
 * needle without spinning the long way round, and to report a deviation from a setpoint.
 */
export function shortestAngleDelta(from: number, to: number): number {
  const d = normalizeDegrees(to - from)
  return d > 180 ? d - 360 : d
}

/**
 * Interpolate between two headings along the shortest path, `t ∈ [0, 1]`; the result is
 * normalized to `[0, 360)`.
 */
export function interpolateAngle(from: number, to: number, t: number): number {
  return normalizeDegrees(from + shortestAngleDelta(from, to) * t)
}

/**
 * Accumulate a new heading onto a continuous (unwrapped) rotation. A CSS rotation that goes
 * `359deg → 1deg` animates backwards through 358°; feeding the previous unwrapped angle and
 * the new heading keeps the rotation continuous (`359 → 361`).
 */
export function unwrapAngle(previous: number, next: number): number {
  return previous + shortestAngleDelta(previous, next)
}

/** Map a value in `[min, max]` to a dial angle (degrees) on a `sweep` starting at `start`. */
export function valueToAngle(
  value: number,
  min: number,
  max: number,
  start: number,
  sweep: number,
): number {
  const span = max - min || 1
  return start + ((value - min) / span) * sweep
}

/** Polar → cartesian with the angle in degrees (0 = up, clockwise). Quantized. */
export function dialPoint(
  cx: number,
  cy: number,
  radius: number,
  degrees: number,
): [number, number] {
  return polarPoint(cx, cy, radius, toRadians(degrees))
}

/**
 * An open circular arc (a stroke, not a filled band) from `start` to `end` degrees,
 * drawn clockwise. `end < start` is read as wrapping through north (`350 → 10` is a 20°
 * arc), which is what a heading sector means. A full turn is split in two so the SVG arc
 * is never degenerate.
 */
export function arcStrokePath(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number,
): string {
  let span = end - start
  if (span < 0) span = normalizeDegrees(span)
  if (span === 0) return ''
  const r = quantize(radius)
  if (span >= 360) {
    const [x0, y0] = dialPoint(cx, cy, radius, start)
    const [x1, y1] = dialPoint(cx, cy, radius, start + 180)
    return `M${x0},${y0}A${r},${r},0,1,1,${x1},${y1}A${r},${r},0,1,1,${x0},${y0}`
  }
  const [x0, y0] = dialPoint(cx, cy, radius, start)
  const [x1, y1] = dialPoint(cx, cy, radius, start + span)
  const large = span > 180 ? 1 : 0
  return `M${x0},${y0}A${r},${r},0,${large},1,${x1},${y1}`
}

export interface DialTickOptions {
  /** Lowest value on the dial. */
  min: number
  /** Highest value on the dial. */
  max: number
  /** Distance between major (labelled) ticks, in value units. */
  majorStep: number
  /** Distance between minor ticks, in value units. Omit for major ticks only. */
  minorStep?: number
  /**
   * Angle (degrees) of `min`.
   *
   * @defaultValue `0`
   */
  start?: number
  /**
   * Total sweep (degrees). `360` makes the dial a full circle, and the tick at `max`
   * (which coincides with `min`) is dropped.
   *
   * @defaultValue `360`
   */
  sweep?: number
  /**
   * Radius the labels sit on, in px — together with `minLabelGap` it decides which labels
   * fit.
   *
   * @defaultValue `0`
   */
  radius?: number
  /**
   * Minimum arc distance (px) between two label centres. A major tick whose label would
   * sit closer than this to the previous label keeps its tick mark but loses its label, so
   * a small dial thins its labels instead of overprinting them.
   *
   * @defaultValue `0`
   */
  minLabelGap?: number
}

export interface DialTick {
  value: number
  /** Dial angle in degrees (unwrapped: `start + fraction × sweep`). */
  angle: number
  major: boolean
  /** Whether this tick's label fits (always `false` for minor ticks). */
  label: boolean
}

/** Round away float noise from repeated stepping (`0.1 * 3` → `0.3`). */
function clean(n: number): number {
  return Math.round(n * 1e9) / 1e9
}

/**
 * Generate dial ticks: majors every `majorStep`, minors every `minorStep` in between, each
 * with its angle, and a label flag thinned so neighbouring labels stay `minLabelGap` px
 * apart (including across the seam of a full circle).
 */
export function dialTicks(options: DialTickOptions): DialTick[] {
  const { min, max, majorStep, minorStep, start = 0, sweep = 360 } = options
  const radius = options.radius ?? 0
  const minLabelGap = options.minLabelGap ?? 0
  if (!(max > min) || !(majorStep > 0)) return []
  const full = Math.abs(sweep) >= 360
  const step = minorStep && minorStep > 0 && minorStep < majorStep ? minorStep : majorStep
  const count = Math.floor(clean((max - min) / step))
  const ticks: DialTick[] = []
  for (let i = 0; i <= count; i++) {
    const value = clean(min + i * step)
    if (full && i > 0 && value >= max) break
    const offset = clean((value - min) / majorStep)
    const major = Math.abs(offset - Math.round(offset)) < 1e-6
    ticks.push({ value, angle: valueToAngle(value, min, max, start, sweep), major, label: major })
  }

  if (minLabelGap > 0 && radius > 0) {
    const arc = (a: number, b: number) => Math.abs(toRadians(b - a)) * radius
    let last: DialTick | undefined
    let first: DialTick | undefined
    for (const t of ticks) {
      if (!t.major) continue
      if (last && arc(last.angle, t.angle) < minLabelGap) {
        t.label = false
        continue
      }
      first ??= t
      last = t
    }
    // Across the seam the last label meets the first one again.
    if (full && first && last && first !== last) {
      const seam = arc(last.angle, first.angle + (sweep >= 0 ? 360 : -360))
      if (seam < minLabelGap) last.label = false
    }
  }
  return ticks
}
