import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Longest edge of the saved PNG. Vision input is billed by area (~pixels / 750 tokens), so
 * a 1280×800 capture costs about 1.3k tokens; a full-resolution full-page one, ten times that.
 */
export const LONG_EDGE = 1280

/** Capture at most this many viewport-heights of a long page. */
export const MAX_SCREENS = 2

export const VIEWPORT_HEIGHT = 800

/** Size to scale a `width`×`height` capture to so its long edge fits {@link LONG_EDGE}. */
export function fit(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, LONG_EDGE / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** A path that is the same for the same page and width, so repeat captures overwrite. */
export function defaultPath(url: string, width: number): string {
  const id = createHash('sha256').update(`${url}\n${width}`).digest('hex').slice(0, 12)
  return join(tmpdir(), 'cascivo-design', `see-${id}.png`)
}
