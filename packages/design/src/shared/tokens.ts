/**
 * The cascivo scales `check` and `see` measure a page against, read from
 * `@cascivo/tokens/tokens.json` (the same manifest the docs and the MCP server use).
 */
import { createRequire } from 'node:module'
import spec from '../check/spec.json' with { type: 'json' }
import { oklabDistance, parseOklch, type RGB } from './color.ts'

/** A length token resolved to CSS pixels. */
export interface LengthToken {
  /** Custom property name, e.g. `--cascivo-space-4`. */
  name: string
  px: number
}

/** A colour token resolved to linear sRGB. */
export interface ColorToken {
  name: string
  rgb: RGB
}

/** Every scale a computed value can be matched against. */
export interface Scales {
  space: LengthToken[]
  text: LengthToken[]
  radius: LengthToken[]
  color: ColorToken[]
}

/** Custom property names per scale: what a page is asked to resolve. */
export interface ScaleNames {
  space: string[]
  text: string[]
  radius: string[]
  color: string[]
}

interface RawToken {
  name: string
  category: string
  role: string
  value: string
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/**
 * Narrow the manifest to the four fields used here.
 *
 * It is read from `node_modules`, so it is a payload this package did not produce: entries
 * of the wrong shape are dropped rather than cast.
 */
export function parseTokens(payload: unknown): RawToken[] {
  if (!Array.isArray(payload)) throw new Error('@cascivo/tokens: tokens.json is not an array')
  const out: RawToken[] = []
  for (const entry of payload) {
    if (!isRecord(entry)) continue
    const { name, category, role, value } = entry
    if (
      typeof name === 'string' &&
      /^--cascivo-[a-z0-9-]+$/.test(name) &&
      typeof category === 'string' &&
      typeof role === 'string' &&
      typeof value === 'string'
    ) {
      out.push({ name, category, role, value })
    }
  }
  return out
}

/** Root font size every `rem` token is resolved against. */
const REM_PX = 16

function literalPx(value: string): number | undefined {
  const m = /^(-?[\d.]+)(px|rem)$/.exec(value.trim())
  if (!m) return undefined
  const n = Number(m[1])
  return m[2] === 'rem' ? n * REM_PX : n
}

type Scale = keyof Scales

/** Which scale a token belongs to; `undefined` for tokens nothing is measured against. */
function scaleOf(token: RawToken): Scale | undefined {
  if (token.category === 'space') return 'space'
  if (token.category === 'radius') return 'radius'
  if (token.category === 'color') return 'color'
  if (token.category === 'typography' && token.role.startsWith('text-')) return 'text'
  return undefined
}

/** Names per scale, for a page to resolve against its own (possibly themed) cascade. */
export function scaleNames(tokens: RawToken[]): ScaleNames {
  const names: ScaleNames = { space: [], text: [], radius: [], color: [] }
  for (const token of tokens) {
    const scale = scaleOf(token)
    if (scale) names[scale].push(token.name)
  }
  return names
}

/**
 * The scales as literal values, for a page that does not load cascivo at all.
 *
 * Only tokens whose value is a literal are kept: an alias (`var(--…)`) or a `calc()` needs
 * a cascade to resolve and would only repeat a literal that is already here.
 */
export function staticScales(tokens: RawToken[]): Scales {
  const scales: Scales = { space: [], text: [], radius: [], color: [] }
  for (const token of tokens) {
    const scale = scaleOf(token)
    if (!scale) continue
    if (scale === 'color') {
      try {
        scales.color.push({ name: token.name, rgb: parseOklch(token.value) })
      } catch {
        // not a literal oklch(): an alias or a gradient
      }
      continue
    }
    const px = literalPx(token.value)
    if (px !== undefined) scales[scale].push({ name: token.name, px })
  }
  return scales
}

let cached: RawToken[] | undefined

/** Load and validate the manifest from the installed `@cascivo/tokens`. */
export function loadTokens(): RawToken[] {
  // `require` rather than a JSON import: no import attributes, so every Node that runs
  // Playwright can load it, and the manifest stays out of this package's bundle.
  cached ??= parseTokens(createRequire(import.meta.url)('@cascivo/tokens/tokens.json'))
  return cached
}

/** Values within this many CSS pixels of a step count as on the scale (sub-pixel layout). */
export const LENGTH_TOLERANCE_PX: number = spec.tolerance.lengthPx

/** The step closest to `px`; ties go to the smaller step. `undefined` for an empty scale. */
export function nearestLength(px: number, scale: readonly LengthToken[]): LengthToken | undefined {
  let best: LengthToken | undefined
  for (const step of scale) {
    const d = Math.abs(step.px - px)
    const bd = best ? Math.abs(best.px - px) : Infinity
    if (d < bd || (d === bd && best !== undefined && step.px < best.px)) best = step
  }
  return best
}

/** True when `px` sits on the scale (within {@link LENGTH_TOLERANCE_PX}). */
export function onLengthScale(px: number, scale: readonly LengthToken[]): boolean {
  const nearest = nearestLength(px, scale)
  return nearest !== undefined && Math.abs(nearest.px - px) <= LENGTH_TOLERANCE_PX
}

/** OKLab distance under which two colours are the same token (8-bit rounding is ~0.005). */
export const COLOR_TOLERANCE: number = spec.tolerance.color

/** The palette colour closest to `rgb`, with its OKLab distance. */
export function nearestColor(
  rgb: RGB,
  palette: readonly ColorToken[],
): { token: ColorToken; distance: number } | undefined {
  let best: { token: ColorToken; distance: number } | undefined
  for (const token of palette) {
    const distance = oklabDistance(rgb, token.rgb)
    if (!best || distance < best.distance) best = { token, distance }
  }
  return best
}

/** True when `px` is a multiple of 4 (the grid a page without tokens is held to). */
export function onFourPxGrid(px: number): boolean {
  const r = Math.abs(px) % 4
  return Math.min(r, 4 - r) <= LENGTH_TOLERANCE_PX
}
