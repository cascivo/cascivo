import type { ContextComponent } from './context.js'
import { intentNames, queryWords, words } from './intent.js'
import type { Registry } from './registry.js'

export interface SelectRelated {
  name: string
  relationship: string
  reason: string
}

export interface SelectResult {
  name: string
  score: number
  why: string
  /** When NOT to use this pick — lets an agent disqualify a wrong match. */
  whenNotToUse: string[]
  /** Related components (alternatives, pairs-with) to consider instead/alongside. */
  related: SelectRelated[]
}

/** A context entry plus the registry's naming hints, which the context bundle does not carry. */
export type SelectCandidate = ContextComponent & { aliases?: string[]; tags?: string[] }

// Name beats alias beats tag beats prose: a component called what the agent asked for is the
// strongest evidence there is, and a mention in a sentence is the weakest.
// An intent ("autocomplete", "choose one", "hover") names its component outright, so it outweighs
// any single word match: "tooltip on hover" must not rank HoverCard first on the word "hover".
const WEIGHT = { intent: 12, name: 5, alias: 4, tag: 3, whenToUse: 2, description: 1 } as const

function matched(need: readonly string[], text: string): string[] {
  const textWords = new Set(words(text))
  return need.filter((w) => textWords.has(w))
}

/** Attach each registry entry's aliases and tags to its context entry (joined on display name). */
export function withRegistryHints(
  components: readonly ContextComponent[],
  registry: Registry,
): SelectCandidate[] {
  const byName = new Map(registry.components.map((c) => [c.meta.name, c]))
  return components.map((c) => {
    const entry = byName.get(c.name)
    if (!entry) return c
    return { ...c, aliases: entry.aliases ?? [], tags: entry.tags }
  })
}

export function selectComponent(need: string, components: SelectCandidate[]): SelectResult[] {
  const needWords = queryWords(need)
  const intended = intentNames(need)
  if (needWords.length === 0 && intended.size === 0) return []

  const scored = components.map((c) => {
    const nameMatches = matched(needWords, c.name)
    const aliasMatches = matched(needWords, (c.aliases ?? []).join(' '))
    const tagMatches = matched(needWords, (c.tags ?? []).join(' '))
    const whenToUseMatches = matched(needWords, c.intent.whenToUse.join(' '))
    const descMatches = matched(needWords, c.description)
    const penalty = matched(needWords, c.intent.whenNotToUse.join(' ')).length
    const intent = intended.get(c.name)

    const score =
      (intent ? WEIGHT.intent : 0) +
      nameMatches.length * WEIGHT.name +
      aliasMatches.length * WEIGHT.alias +
      tagMatches.length * WEIGHT.tag +
      whenToUseMatches.length * WEIGHT.whenToUse +
      descMatches.length * WEIGHT.description

    const list = (ws: string[]) => ws.map((w) => `'${w}'`).join(', ')
    let why = ''
    if (intent) why = `Matched intent '${intent}'`
    else if (nameMatches.length > 0) why = `Matched: ${list(nameMatches)} in name`
    else if (aliasMatches.length > 0) why = `Matched: ${list(aliasMatches)} in aliases`
    else if (whenToUseMatches.length > 0) {
      const bestSentence = c.intent.whenToUse
        .map((s) => ({ s, count: matched(needWords, s).length }))
        .filter((x) => x.count > 0)
        .sort((a, b) => b.count - a.count)[0]?.s
      why = `Matched: ${list(whenToUseMatches)} in whenToUse — "${bestSentence ?? ''}"`
    } else if (tagMatches.length > 0) why = `Matched: ${list(tagMatches)} in tags`
    else if (descMatches.length > 0) why = `Matched: ${list(descMatches)} in description`

    return {
      name: c.name,
      score,
      penalty,
      why,
      whenNotToUse: c.intent.whenNotToUse ?? [],
      related: c.intent.related ?? [],
    }
  })

  // whenNotToUse is a tiebreak, not a penalty: it names the need it rejects, so subtracting it
  // pushed the right component down whenever the rejection sentence repeated the need's words.
  const order = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
    b.score - a.score || a.penalty - b.penalty || a.name.localeCompare(b.name)

  const top3 = [...scored]
    .filter((r) => r.score > 0)
    .sort(order)
    .slice(0, 3)

  // Related bonus: +1 if a top-3 component points at this component.
  const relatedBonus = new Map<string, number>()
  for (const r of top3) {
    for (const rel of r.related) {
      relatedBonus.set(rel.name, (relatedBonus.get(rel.name) ?? 0) + 1)
    }
  }

  return scored
    .map((r) => ({ ...r, score: r.score + (relatedBonus.get(r.name) ?? 0) }))
    .filter((r) => r.score > 0)
    .sort(order)
    .slice(0, 5)
    .map(({ name, score, why, whenNotToUse, related }) => ({
      name,
      score,
      why,
      whenNotToUse,
      related,
    }))
}
