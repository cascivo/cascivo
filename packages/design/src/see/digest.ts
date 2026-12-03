import { tokenRule, usesCascivo, pageScales, group } from '../check/rules.ts'
import type { InPageResult } from '../shared/inpage.ts'
import type { Scales } from '../shared/tokens.ts'

/** The digest never exceeds this many lines, whatever the page. */
export const DIGEST_MAX_LINES = 40

const LANDMARKS_MAX = 10
const HEADINGS_MAX = 16
const OFF_SCALE_MAX = 8

const more = (hidden: number): string[] => (hidden > 0 ? [`  … ${hidden} more`] : [])

/**
 * Reduce a page to the text an agent needs beside the screenshot: where the regions are,
 * how the headings nest, and which values are off the scale.
 *
 * Deliberately not the accessibility tree: that is thousands of tokens of what the
 * screenshot already shows.
 *
 * @param page - What the browser measured.
 * @param fallback - Scales to hold a page without cascivo tokens to.
 */
export function digest(page: InPageResult, fallback: Scales): string {
  const lines: string[] = [
    `${page.title || '(untitled)'} — viewport ${page.viewport.width}×${page.viewport.height}, page ${page.page.width}×${page.page.height}`,
  ]

  lines.push(`landmarks (x,y w×h):${page.landmarks.length === 0 ? ' none' : ''}`)
  for (const l of page.landmarks.slice(0, LANDMARKS_MAX)) {
    const label = l.label ? ` "${l.label}"` : ''
    lines.push(`  ${l.role}${label} ${l.box.x},${l.box.y} ${l.box.w}×${l.box.h}`)
  }
  lines.push(...more(page.landmarks.length - LANDMARKS_MAX))

  lines.push(`headings:${page.headings.length === 0 ? ' none' : ''}`)
  for (const h of page.headings.slice(0, HEADINGS_MAX)) {
    lines.push(`  ${'  '.repeat(Math.max(0, h.level - 1))}h${h.level} ${h.text}`)
  }
  lines.push(...more(page.headings.length - HEADINGS_MAX))

  const cascivo = usesCascivo(page.scales)
  // Per value, merged by fix: the digest is a glance, not the per-rule report `check` gives.
  const raw = tokenRule(page.elements, cascivo ? pageScales(page.scales) : fallback, cascivo)
  const off = group(raw.map(({ value: _value, share: _share, ...rest }) => rest))
    .slice()
    .sort((a, b) => b.count - a.count)
  lines.push(
    `off-scale (${cascivo ? 'cascivo tokens' : '4px grid'}):${off.length === 0 ? ' none' : ''}`,
  )
  for (const f of off.slice(0, OFF_SCALE_MAX)) {
    lines.push(`  ${f.message}${f.count > 1 ? ` ×${f.count}` : ''} → ${f.fix}`)
  }
  lines.push(...more(off.length - OFF_SCALE_MAX))

  return lines.slice(0, DIGEST_MAX_LINES).join('\n')
}
