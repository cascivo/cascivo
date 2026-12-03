import spec from './spec.json' with { type: 'json' }
import type { Category, Finding, Level, Score } from './types.ts'

/**
 * The whole scoring model, in one table: `spec.json`, which cascivo-blitz's native audit
 * reads too.
 *
 * `weight` is a category's share of the total. A category starts at 100 and loses
 * {@link PENALTY} points per occurrence, but one rule can never cost more than
 * {@link RULE_CAP}: forty off-scale paddings are one habit, not forty problems.
 *
 * A token rule carries `share`, the fraction of the values it measured that are off-scale, and
 * loses `RULE_CAP * share`: a count saturates after a few hits, a share keeps telling a page
 * with one stray padding from one that ignores the scale.
 */
export const WEIGHTS: Record<Category, number> = spec.weights

/** Points one occurrence costs its category. */
export const PENALTY: Record<Level, number> = spec.penalty

/** The most a single rule can take from its category. */
export const RULE_CAP: number = spec.ruleCap

/** Order categories are reported in. */
export const CATEGORIES = Object.keys(WEIGHTS) as Category[]

/** Score findings: 0-100 per category, and their weighted mean. Pure. */
export function score(findings: readonly Finding[]): Score {
  const lost = new Map<string, number>()
  for (const f of findings) {
    const key = `${f.category}\n${f.rule}`
    if (f.share !== undefined) lost.set(key, RULE_CAP * Math.min(1, Math.max(0, f.share)))
    else lost.set(key, Math.min(RULE_CAP, (lost.get(key) ?? 0) + PENALTY[f.level] * f.count))
  }
  const categories = {} as Record<Category, number>
  for (const category of CATEGORIES) categories[category] = 100
  for (const [key, points] of lost) {
    const category = key.slice(0, key.indexOf('\n')) as Category
    categories[category] = Math.max(0, Math.round(categories[category] - points))
  }
  let sum = 0
  let weight = 0
  for (const category of CATEGORIES) {
    sum += categories[category] * WEIGHTS[category]
    weight += WEIGHTS[category]
  }
  return { total: Math.round(sum / weight), categories }
}
