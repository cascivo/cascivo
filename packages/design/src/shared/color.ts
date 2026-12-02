/**
 * Colour maths shared by `check`, `see`, `theme` and the repo's own contrast gates
 * (`scripts/checks/color/*` import this file rather than keeping a second copy).
 *
 * Everything here is a pure function over numbers, so it runs unchanged in Node, in a
 * test, and under `node --experimental-strip-types` (erasable syntax only).
 */

/** Linear sRGB triple, each component in [0..1]. */
export type RGB = [number, number, number]

/** An OKLCH colour: lightness 0..1, chroma 0..~0.4, hue in degrees. */
export interface Oklch {
  l: number
  c: number
  h: number
}

/** WCAG 2.2 AA minimum contrast for normal-size text. */
export const AA_TEXT = 4.5
/** WCAG 2.2 AA minimum contrast for large text (>=24px, or >=18.66px bold). */
export const AA_LARGE_TEXT = 3

// ── oklch ↔ oklab ↔ linear sRGB (Björn Ottosson's matrices) ─────────────────

function oklabToLinearSrgb(L: number, a: number, b: number): RGB {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b

  const l = l_ * l_ * l_
  const m = m_ * m_ * m_
  const s = s_ * s_ * s_

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** Linear sRGB → OKLab `[L, a, b]`. */
export function linearSrgbToOklab(rgb: RGB): [number, number, number] {
  const [r, g, b] = rgb
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** Convert oklch to linear sRGB. Output may extend slightly outside [0,1] for
 *  out-of-gamut colors; callers that need display values should clamp. */
export function oklchToSrgb(l: number, c: number, h: number): RGB {
  const hRad = (h * Math.PI) / 180
  return oklabToLinearSrgb(l, c * Math.cos(hRad), c * Math.sin(hRad))
}

/** Linear sRGB → OKLCH. Hue is 0 for a colour with no chroma. */
export function srgbToOklch(rgb: RGB): Oklch {
  const [l, a, b] = linearSrgbToOklab(rgb)
  const c = Math.hypot(a, b)
  if (c < 1e-4) return { l, c: 0, h: 0 }
  const h = (Math.atan2(b, a) * 180) / Math.PI
  return { l, c, h: h < 0 ? h + 360 : h }
}

/** Euclidean distance in OKLab: ~0.02 is a just-noticeable step. */
export function oklabDistance(a: RGB, b: RGB): number {
  const [l1, a1, b1] = linearSrgbToOklab(a)
  const [l2, a2, b2] = linearSrgbToOklab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

// ── gamma, hex, 8-bit ───────────────────────────────────────────────────────

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** 8-bit gamma-encoded sRGB channels (0..255) → linear sRGB. */
export function srgb8ToLinear(r: number, g: number, b: number): RGB {
  return [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)]
}

/** Linear sRGB → `#rrggbb`, clamping anything out of gamut. */
export function rgbToHex(rgb: RGB): string {
  return `#${rgb
    .map((v) =>
      Math.round(toGamma(clamp01(v)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** Parse `#rgb` / `#rrggbb` (the `#` is optional) into linear sRGB. */
export function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) throw new Error(`hexToRgb: cannot parse "${hex}"`)
  const raw = m[1]!
  const full = raw.length === 3 ? [...raw].map((ch) => ch + ch).join('') : raw
  const n = Number.parseInt(full, 16)
  return srgb8ToLinear((n >> 16) & 255, (n >> 8) & 255, n & 255)
}

// ── WCAG contrast ───────────────────────────────────────────────────────────

/** WCAG 2.x relative luminance of a linear sRGB color (IEC 61966-2-1). */
export function relativeLuminance(rgb: RGB): number {
  const [r, g, b] = rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.x contrast ratio between two linear sRGB colors. Range: [1, 21]. */
export function contrastRatio(a: RGB, b: RGB): number {
  const L1 = relativeLuminance(a)
  const L2 = relativeLuminance(b)
  const lighter = Math.max(L1, L2)
  const darker = Math.min(L1, L2)
  return (lighter + 0.05) / (darker + 0.05)
}

// ── oklch() strings ─────────────────────────────────────────────────────────

/** Parse an oklch() CSS value into its numbers. Accepts `%` on L and C. Ignores alpha. */
export function parseOklchValue(value: string): Oklch {
  const m = value.match(/oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+)\s*(?:\/[^)]+)?\)/i)
  if (!m) throw new Error(`parseOklch: cannot parse "${value}"`)
  const l = m[1]!.endsWith('%') ? parseFloat(m[1]!) / 100 : parseFloat(m[1]!)
  const c = m[2]!.endsWith('%') ? parseFloat(m[2]!) / 100 : parseFloat(m[2]!)
  return { l, c, h: parseFloat(m[3]!) }
}

/**
 * Parse an oklch() CSS value string, e.g. "oklch(0.74 0.13 70)", into
 * linear sRGB. Accepts optional percentage on L and C. Ignores alpha.
 */
export function parseOklch(value: string): RGB {
  const { l, c, h } = parseOklchValue(value)
  return oklchToSrgb(l, c, h)
}

const trim = (n: number, digits: number): string => String(Number(n.toFixed(digits)))

/** Format as a CSS `oklch()` value with stable, short numbers. */
export function formatOklch(color: Oklch): string {
  return `oklch(${trim(color.l, 3)} ${trim(color.c, 3)} ${trim(color.h, 1)})`
}

// ── gamut + contrast fitting ────────────────────────────────────────────────

const inGamut = (rgb: RGB): boolean => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4)

/**
 * Lower chroma until the colour is displayable in sRGB.
 *
 * A browser clips or maps an out-of-gamut `oklch()`, so a contrast ratio computed on the
 * unmapped numbers is not the ratio on screen. Fitting first keeps the two the same.
 */
export function fitGamut(color: Oklch): Oklch {
  const l = clamp01(color.l)
  let c = Math.max(0, color.c)
  while (c > 0 && !inGamut(oklchToSrgb(l, c, color.h))) c = Math.max(0, c - 0.005)
  return { l, c, h: color.h }
}

/** Displayable linear sRGB for an OKLCH colour. */
export function oklchToDisplayRgb(color: Oklch): RGB {
  const { l, c, h } = fitGamut(color)
  const [r, g, b] = oklchToSrgb(l, c, h)
  return [clamp01(r), clamp01(g), clamp01(b)]
}

/**
 * Move `fg`'s lightness away from `bg`, in 0.005 steps, until the pair reaches `min`.
 *
 * Hue is kept and chroma only drops as far as the gamut forces, so the result is the
 * nearest colour of the same family that reads. Returns the best reachable colour when
 * even black or white cannot reach `min` (a mid-grey background at 7:1, say).
 */
export function ensureContrast(fg: Oklch, bg: RGB, min: number = AA_TEXT): Oklch {
  const ratio = (c: Oklch): number => contrastRatio(oklchToDisplayRgb(c), bg)
  let best = fitGamut(fg)
  if (ratio(best) >= min) return best
  // Whichever pole contrasts more with the background is the direction that can succeed.
  const step = contrastRatio([0, 0, 0], bg) >= contrastRatio([1, 1, 1], bg) ? -0.005 : 0.005
  for (let l = best.l + step; l >= 0 && l <= 1; l += step) {
    const next = fitGamut({ l, c: fg.c, h: fg.h })
    if (ratio(next) > ratio(best)) best = next
    if (ratio(best) >= min) return best
  }
  const pole = fitGamut({ l: step < 0 ? 0 : 1, c: 0, h: fg.h })
  return ratio(pole) > ratio(best) ? pole : best
}
