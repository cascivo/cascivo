import {
  ACCENT_CHROMA_RANGE,
  ACCENT_HUE_RANGE,
  DEFAULT_CONFIG,
  FONT_FAMILIES,
  RADIUS_STOPS,
  type FontFamily,
  type RadiusStop,
  type ThemeConfig,
} from './config.js'

/** Encode a theme config as a URL-safe base64 string (shared by the /create URL
 *  hash and the CLI `--from` handoff, so the two never drift). */
export function configToHash(config: ThemeConfig): string {
  const json = JSON.stringify(config)
  return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function clamp(value: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, value))
}

/** The stop nearest to `value`: radius is a discrete scale, not a free number. */
function nearestRadius(value: number): RadiusStop {
  let best: RadiusStop = RADIUS_STOPS[0]
  for (const stop of RADIUS_STOPS) {
    if (Math.abs(stop - value) < Math.abs(best - value)) best = stop
  }
  return best
}

function isFontFamily(value: unknown): value is FontFamily {
  return FONT_FAMILIES.some((f) => f === value)
}

/** Decode a hash produced by {@link configToHash}. Returns null on malformed
 *  input; unknown, missing or wrongly typed fields fall back to
 *  {@link DEFAULT_CONFIG} and numbers are clamped into the builder's ranges. The
 *  hash arrives from a URL or a pasted CLI flag, so nothing in it is trusted. */
export function hashToConfig(hash: string): ThemeConfig | null {
  if (!hash) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(atob(hash.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  const raw: Record<string, unknown> = { ...parsed }

  const hue = finite(raw['accentHue'])
  const chroma = finite(raw['accentChroma'])
  const radius = finite(raw['radiusBase'])
  const font = raw['fontFamily']
  const preset = raw['presetId']
  return {
    baseMode: raw['baseMode'] === 'dark' ? 'dark' : 'light',
    accentHue: hue === undefined ? DEFAULT_CONFIG.accentHue : clamp(hue, ACCENT_HUE_RANGE),
    accentChroma:
      chroma === undefined ? DEFAULT_CONFIG.accentChroma : clamp(chroma, ACCENT_CHROMA_RANGE),
    radiusBase: radius === undefined ? DEFAULT_CONFIG.radiusBase : nearestRadius(radius),
    fontFamily: isFontFamily(font) ? font : DEFAULT_CONFIG.fontFamily,
    presetId: typeof preset === 'string' ? preset : null,
  }
}
