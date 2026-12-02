// oklch → linear sRGB lives in @cascivo/design (one copy for the package and the gates).
import { oklchToSrgb, type RGB } from '../../../packages/design/src/shared/color.ts'

export { oklchToSrgb, type RGB }

// ── CVD simulation matrices ─────────────────────────────────────────────────
// Protan/deutan: Viénot et al. 1999, severity=1 (dichromacy).
// Tritan: Brettel et al. 1997, dichromacy.

const MATRICES = {
  protan: [
    [0.20126, 0.99183, -0.19309],
    [0.13307, 0.72521, 0.14172],
    [0.01592, 0.02985, 0.95424],
  ] as const,
  deutan: [
    [0.43054, 0.56946, 0.0],
    [0.11167, 0.88833, 0.0],
    [0.0, 0.11888, 0.88112],
  ] as const,
  tritan: [
    [1.0, 0.14461, -0.14461],
    [0.0, 0.97135, 0.02865],
    [0.0, 0.86717, 0.13283],
  ] as const,
}

/** Simulate color-vision deficiency on a linear sRGB color using
 *  Viénot 1999 (protan/deutan) and Brettel 1997 (tritan) matrices. */
export function simulate(rgb: RGB, type: 'protan' | 'deutan' | 'tritan'): RGB {
  const m = MATRICES[type]
  const [r, g, b] = rgb
  return [
    m[0][0] * r + m[0][1] * g + m[0][2] * b,
    m[1][0] * r + m[1][1] * g + m[1][2] * b,
    m[2][0] * r + m[2][1] * g + m[2][2] * b,
  ]
}

// ── Distinguishability ──────────────────────────────────────────────────────

/**
 * Euclidean distance in linear RGB of the CVD-simulated colors.
 * Threshold: 0.1 (empirically sufficient for dichromacy discrimination).
 * Returns true when the two colors are perceptually distinguishable under
 * the given CVD type.
 */
export function distinguishable(a: RGB, b: RGB, type: 'protan' | 'deutan' | 'tritan'): boolean {
  const THRESHOLD = 0.1
  const sa = simulate(a, type)
  const sb = simulate(b, type)
  const dist = Math.sqrt((sa[0] - sb[0]) ** 2 + (sa[1] - sb[1]) ** 2 + (sa[2] - sb[2]) ** 2)
  return dist >= THRESHOLD
}
