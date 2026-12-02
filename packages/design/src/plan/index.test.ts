import { describe, expect, it } from 'vitest'
import { validateView } from '../../../render/src/validate.ts'
import { catalogue } from '../catalogue/index.ts'
import { CV_BINARY, cvCheck, cvNames, cvStructureErrors } from './cv-testing.ts'
import { FRAGMENTS } from './fragments.ts'
import { plan } from './index.ts'
import { COMPONENTS } from './registry.generated.ts'
import { bm25, tokenize } from './score.ts'

/** A brief per archetype, worded the way a person would ask. */
const BRIEFS: Record<string, string> = {
  landing: 'landing page for a note-taking product with testimonials and an faq',
  pricing: 'pricing page with three plans and a comparison table',
  dashboard: 'analytics dashboard with a revenue chart and a kanban board',
  list: 'users table with search and filters',
  detail: 'invoice detail page with activity history and tabs',
  settings: 'account settings with notification preferences',
  auth: 'login screen',
  onboarding: 'onboarding wizard with three steps',
  empty: '404 not found',
  article: 'docs article with a table of contents',
  checkout: 'checkout form with an order summary and a validation error',
}
const ALL = [...Object.values(BRIEFS), 'zzz qqq', '']

/** A deliberately high estimate (real tokenizers average nearer four characters). */
const tokens = (text: string): number => Math.ceil(text.length / 3)

describe('score', () => {
  it('tokenizes without stop words and folds plurals', () => {
    expect(tokenize('A Pricing page, with 3 plans & FAQs!')).toEqual(['pricing', 'plan', 'faq'])
    expect(tokenize('address')).toEqual(['address'])
  })

  it('ranks the document that has the term, and scores a miss as zero', () => {
    const s = bm25([tokenize('pricing plans'), tokenize('dashboard metrics'), tokenize('login')])
    expect(s.score(0, ['pricing'])).toBeGreaterThan(0)
    expect(s.score(1, ['pricing'])).toBe(0)
    expect(s.has(2, 'login')).toBe(true)
  })
})

describe('plan', () => {
  it.each(Object.entries(BRIEFS))('matches %s', (archetype, brief) => {
    const result = plan(brief)
    expect(result.archetype).toBe(archetype)
    expect(result.score).toBeGreaterThan(0)
  })

  it('has a brief for every archetype', () => {
    expect(Object.keys(BRIEFS).sort()).toEqual(
      catalogue()
        .map((a) => a.id)
        .sort(),
    )
  })

  it.each(ALL)('is byte-identical on a second run: %j', (brief) => {
    for (const format of ['cv', 'view'] as const) {
      expect(JSON.stringify(plan(brief, { format }))).toBe(JSON.stringify(plan(brief, { format })))
    }
  })

  it('does not depend on case, punctuation or spacing of the brief words', () => {
    const a = plan('pricing page with three plans')
    const b = plan('  PRICING page,   with three plans!! ')
    expect({ ...b, output: '' }).toEqual({ ...a, output: '' })
  })

  it('defaults to cv, and falls back to the first archetype with score 0', () => {
    const result = plan('zzz qqq')
    expect(result.format).toBe('cv')
    expect(result.score).toBe(0)
    expect(result.archetype).toBe(catalogue()[0]?.id)
    expect(result.unmatched).toEqual(['zzz', 'qqq'])
  })

  it('reports brief words it could not place, and only those', () => {
    const result = plan(BRIEFS['dashboard'] ?? '')
    expect(result.unmatched).toContain('kanban')
    expect(result.unmatched).not.toContain('dashboard')
    expect(result.unmatched).not.toContain('chart')
  })

  it('adds an optional slot only when the brief asks for it', () => {
    expect(plan('pricing page').slots).toEqual(['hero', 'plans'])
    expect(plan('pricing page with faq').slots).toEqual(['hero', 'plans', 'faq'])
  })

  it.each(ALL)('names at most eight registry components, with few props: %j', (brief) => {
    const { components, slots } = plan(brief)
    const known = new Set(COMPONENTS.map((c) => c.name))
    expect(components.length).toBeGreaterThan(0)
    expect(components.length).toBeLessThanOrEqual(8)
    expect(new Set(components.map((c) => c.name)).size).toBe(components.length)
    for (const c of components) {
      expect(known.has(c.name), c.name).toBe(true)
      expect(c.props.length).toBeLessThanOrEqual(5)
      if (c.slot !== undefined) expect(slots).toContain(c.slot)
    }
  })

  it('suggests a registry component for a brief word no slot covers', () => {
    const extra = plan('dashboard with a calendar').components.filter((c) => c.slot === undefined)
    expect(extra.map((c) => c.name)).toContain('calendar')
  })

  it.each(ALL)('stays under 1.5k tokens in both formats: %j', (brief) => {
    expect(tokens(plan(brief).output)).toBeLessThanOrEqual(1500)
    expect(tokens(plan(brief, { format: 'view' }).output)).toBeLessThanOrEqual(1500)
  })

  it('keeps a hostile brief inside the title line', () => {
    const { output } = plan('pricing "quoted"\n@brand #000 \\ end')
    expect(cvStructureErrors(output, cvNames())).toEqual([])
    expect(output.split('\n').filter((l) => l.startsWith('@'))).toHaveLength(1)
  })
})

describe('plan: cv output', () => {
  it('says the slots fix content order, not visual layout', () => {
    const head = plan('a pricing page with three plans').output.split('\n').slice(0, 3)
    expect(head[0]).toMatch(/^# plan: pricing \(score [\d.]+\) — placeholder copy$/)
    expect(head[1]).toBe(
      '# slots: content order only, not visual layout. Composition comes from DESIGN.md.',
    )
  })

  const names = cvNames()

  it.each(ALL)('is well-formed .cv with known nodes: %j', (brief) => {
    expect(cvStructureErrors(plan(brief).output, names)).toEqual([])
  })

  it('every fragment is well-formed', () => {
    for (const [slot, f] of Object.entries(FRAGMENTS)) {
      expect(cvStructureErrors(f.cv.join('\n'), names), slot).toEqual([])
    }
  })

  // The authority, when a cargo build is present (`cargo build -p cascivo-html-cli`). The
  // structural checks above run everywhere, so a JS-only checkout is still covered.
  describe.runIf(CV_BINARY !== undefined)('against cascivo-html check', () => {
    it.each(ALL)('accepts the plan: %j', (brief) => {
      expect(cvCheck(plan(brief).output)).toBe('')
    })

    it('accepts every fragment', () => {
      for (const [slot, f] of Object.entries(FRAGMENTS)) {
        expect(cvCheck(`${f.cv.join('\n')}\n`), slot).toBe('')
      }
    })
  })
})

describe('plan: view output', () => {
  it.each(ALL)('is a ViewConfig @cascivo/render accepts: %j', (brief) => {
    const { output } = plan(brief, { format: 'view' })
    expect(validateView(JSON.parse(output))).toEqual({ valid: true, errors: [] })
  })

  it('every fragment validates on its own', () => {
    for (const [slot, f] of Object.entries(FRAGMENTS)) {
      const config = { version: 1, view: { regions: { main: f.view } } }
      expect(validateView(config), slot).toEqual({ valid: true, errors: [] })
    }
  })
})
