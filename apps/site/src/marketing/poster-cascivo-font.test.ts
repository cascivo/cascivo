import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./poster.css', import.meta.url), 'utf8')

// The "Cascivo Fonts" choice keeps the poster's voice (heavy caps) and sets it in the families
// by role: Condensed display, Sans body, Serif ledes, Mono labels.
describe('Cascivo Fonts type system', () => {
  const display = css.match(/html:root\[data-font='cascivo'\]\s*:where\(([^)]*)\)\s*\{([^}]*)\}/)
  const tokens = css.match(/:root\[data-font='cascivo'\]\s*\{([^}]*)\}/)?.[1] ?? ''

  it('keeps every display headline in caps with lining tabular figures', () => {
    expect(display).not.toBeNull()
    const [, selectors, body] = display as RegExpMatchArray
    for (const s of ['.pg-display', '.cta-band h2', '.proof-hero h1', '.doc-head h1']) {
      expect(selectors).toContain(s)
    }
    expect(body).toMatch(/text-transform:\s*uppercase/)
    expect(body).toMatch(/font-variant-numeric:\s*lining-nums tabular-nums/)
    expect(selectors).not.toMatch(/eyebrow/)
  })

  it('sets the caps-only headlines with the plain I and no positive tracking', () => {
    const [, , body] = display as RegExpMatchArray
    // the slabbed default I read as a stray serif face in "UI." and "ADJECTIVES"
    expect(body).toMatch(/font-feature-settings:\s*'case',\s*'ss02'/)
    const heavy = css.match(
      /html:root\[data-font='cascivo'\] :where\(\.pg-display, \.pg-stat-value[^)]*\)\s*\{([^}]*)\}/,
    )?.[1]
    expect(heavy).toMatch(/font-weight:\s*900/)
    // +0.004em at 900 spread the narrow caps into monospaced-looking lines
    expect(heavy).toMatch(/letter-spacing:\s*-0\.\d+em/)
  })

  it('assigns each family its role', () => {
    expect(tokens).toMatch(/--cascivo-font-display:\s*'Cascivo Condensed'/)
    expect(tokens).toMatch(/--cascivo-font-sans:\s*'Cascivo Sans'/)
    expect(tokens).toMatch(/--cascivo-font-mono:\s*'Cascivo Mono'/)
    expect(tokens).toMatch(/--cascivo-font-serif:\s*'Cascivo Serif'/)
    // One face for every small uppercase line: eyebrows match the Mono stat captions.
    expect(tokens).toMatch(/--cascivo-font-eyebrow:\s*var\(--cascivo-font-mono\)/)
  })

  it('sets ledes in Serif', () => {
    const lede = css.match(/:where\(\s*\.pg-lede,[^)]*\)\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(lede).toMatch(/font-family:\s*var\(--cascivo-font-serif\)/)
  })
})

describe('Headlines in every font', () => {
  it('loosens the tight tracking for Cascivo Serif', () => {
    const serif = css.match(/:root\[data-font='cascivo-serif'\]\s*\{([^}]*)\}/)?.[1] ?? ''
    const tight = serif.match(/--cascivo-tracking-tight:\s*(-?[\d.]+)em/)?.[1]
    expect(Number(tight)).toBeGreaterThanOrEqual(-0.01)
  })

  it('paints the acid mark beneath the line above it, whatever the font', () => {
    // The fill is taller than the leading: painted in order, it cut off the foot of "YOUR".
    const isolate = css.match(/\n([^{}\n]*):has\(\.pg-mark[^{]*\{\s*isolation:\s*isolate/)?.[1]
    const mark = css.match(/\n([^{}\n]*\.pg-mark[^{]*)\{[^}]*z-index:\s*-1/)?.[1]
    for (const selector of [isolate, mark]) {
      expect(selector).toContain('.pg-display')
      expect(selector).toContain('.proof-hero h1')
      expect(selector).not.toContain('data-font')
    }
  })

  it('does not set Cascivo caps at the default stack’s tight tracking', () => {
    const single = css.match(
      /html:root:is\(\s*\[data-font='cascivo-sans'\],\s*\[data-font='cascivo-serif'\],\s*\[data-font='cascivo-condensed'\]\s*\)\s*:where\(([^)]*)\)\s*\{([^}]*)\}/,
    )
    expect(single?.[1]).toContain('.pg-display')
    expect(Number(single?.[2]?.match(/letter-spacing:\s*(-[\d.]+)em/)?.[1])).toBeGreaterThan(-0.03)
  })
})
