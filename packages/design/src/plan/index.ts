import { ARCHETYPES } from '../catalogue/archetypes.generated.ts'
import type { ArchetypeStates, PageArchetype } from '../catalogue/types.ts'
import { FRAGMENTS, type ViewNode } from './fragments.ts'
import { COMPONENTS } from './registry.generated.ts'
import { bm25, tokenize } from './score.ts'

/** Output formats {@link plan} can emit: `.cv` text or a ViewConfig JSON document. */
export type PlanFormat = 'cv' | 'view'

/** Options for {@link plan}. */
export interface PlanOptions {
  /** Output format. Defaults to `cv`. */
  format?: PlanFormat
}

/** A registry component the plan uses or suggests. */
export interface PlanComponent {
  /** Registry name, as `npx cascivo add <name>` takes it. */
  name: string
  /** The slot it fills. Absent for a suggestion matched from the brief alone. */
  slot?: string
  /** The props that matter, as `name: type` (`name?` when optional). */
  props: readonly string[]
}

/** The archetype's rules for the page, for the agent to honour while filling the plan in. */
export interface PlanRules {
  layout: string
  states: ArchetypeStates
  mobile: readonly string[]
  a11y: readonly string[]
  antiPatterns: readonly string[]
}

/** A page plan derived from a brief. */
export interface PlanResult {
  /** Id of the page archetype the brief was matched to. */
  archetype: string
  /** How strongly the brief matched it. `0` means no keyword matched and this is the default. */
  score: number
  /** Format of `output`. */
  format: PlanFormat
  /** The plan itself, in `format`. */
  output: string
  /** Slots in the plan, in page order. */
  slots: readonly string[]
  /** At most eight components: the ones filling slots first, then matches from the brief. */
  components: readonly PlanComponent[]
  /** Ready-made page blocks for this archetype (`npx cascivo add <name>`). */
  blocks: readonly string[]
  /** Brief words nothing here accounts for. The caller decides what they mean. */
  unmatched: readonly string[]
  /** The archetype's rules. */
  rules: PlanRules
}

const MAX_COMPONENTS = 8
const MAX_UNMATCHED = 12

// Keywords count three times: a brief that says "pricing" should beat one whose archetype
// merely mentions prices in its description.
const archetypeDocs = ARCHETYPES.map((a) => {
  const keywords = tokenize(a.keywords.join(' '))
  return [...keywords, ...keywords, ...keywords, ...tokenize(`${a.title} ${a.description}`)]
})
const archetypeScorer = bm25(archetypeDocs)
const componentScorer = bm25(COMPONENTS.map((c) => tokenize(`${c.name} ${c.text}`)))
const componentIndex = new Map(COMPONENTS.map((c, i) => [c.name, i]))
const componentNames = new Map(COMPONENTS.map((c) => [c.name, new Set(tokenize(c.name))]))
const slotWords = new Map(
  Object.entries(FRAGMENTS).map(([id, f]) => [id, new Set(tokenize(`${id} ${f.kw.join(' ')}`))]),
)

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}

function pickArchetype(terms: readonly string[]): { archetype: PageArchetype; score: number } {
  let best = 0
  let bestScore = 0
  // Strictly greater: on a tie the earlier archetype wins, so the order of the catalogue is
  // the tie-break and the result never depends on float noise between equal scores.
  ARCHETYPES.forEach((_, i) => {
    const score = round(archetypeScorer.score(i, terms))
    if (score > bestScore) {
      best = i
      bestScore = score
    }
  })
  const archetype = ARCHETYPES[best]
  if (!archetype) throw new Error('@cascivo/design: the archetype catalogue is empty')
  return { archetype, score: bestScore }
}

function fragment(slot: string): (typeof FRAGMENTS)[string] {
  const f = FRAGMENTS[slot]
  if (!f) throw new Error(`@cascivo/design: slot "${slot}" has no fragment`)
  return f
}

/** One line of `.cv` comment or directive text: no line breaks, no quote that could end it. */
function oneLine(text: string, max: number): string {
  const flat = text.replace(/["\\]/g, '').replace(/\s+/g, ' ').trim()
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`
}

function renderCv(brief: string, r: Omit<PlanResult, 'output' | 'format'>): string {
  const { states } = r.rules
  const lines = [
    `# plan: ${r.archetype} (score ${r.score}) — placeholder copy`,
    // Builders read the slot list as a layout and stacked it top to bottom, every time.
    '# slots: content order only, not visual layout. Composition comes from DESIGN.md.',
    `# layout: ${r.rules.layout}`,
    `# states: empty = ${states.empty} | loading = ${states.loading} | error = ${states.error}`,
    `# mobile: ${r.rules.mobile.join('; ')}`,
    `# a11y: ${r.rules.a11y.join('; ')}`,
    `# avoid: ${r.rules.antiPatterns.join('; ')}`,
  ]
  const extra = r.components.filter((c) => c.slot === undefined).map((c) => c.name)
  if (extra.length > 0) lines.push(`# also consider: ${extra.join(', ')}`)
  if (r.blocks.length > 0) lines.push(`# blocks: ${r.blocks.join(', ')}`)
  if (r.unmatched.length > 0) lines.push(`# unmatched: ${r.unmatched.join(', ')}`)
  lines.push(`@title "${oneLine(brief, 60)}"`)
  for (const slot of r.slots) lines.push(`# ${slot}`, ...fragment(slot).cv)
  return `${lines.join('\n')}\n`
}

function renderView(slots: readonly string[]): string {
  const main: ViewNode[] = slots.flatMap((slot) => fragment(slot).view)
  return `${JSON.stringify({ version: 1, view: { regions: { main } } })}\n`
}

/**
 * Turn a brief into a page plan. Deterministic: the same brief gives byte-identical output.
 * No model is involved: the brief is scored against the archetype catalogue and the registry's
 * intent metadata by keyword (BM25), and what it cannot place comes back in `unmatched`.
 *
 * @param brief - What the page is for, in plain words.
 * @param options - Output settings.
 */
export function plan(brief: string, options: PlanOptions = {}): PlanResult {
  const format = options.format ?? 'cv'
  const terms = [...new Set(tokenize(brief))]
  const { archetype, score } = pickArchetype(terms)
  const archetypeAt = ARCHETYPES.indexOf(archetype)

  const slots = archetype.slots
    .filter((s) => !s.optional || terms.some((t) => slotWords.get(s.id)?.has(t)))
    .map((s) => s.id)

  const components: PlanComponent[] = []
  const used = new Set<string>()
  const add = (name: string, slot?: string): void => {
    const at = componentIndex.get(name)
    if (at === undefined || used.has(name) || components.length >= MAX_COMPONENTS) return
    used.add(name)
    const props = COMPONENTS[at]?.props ?? []
    components.push(slot === undefined ? { name, props } : { name, slot, props })
  }
  // Round-robin over the slots, so a page with many slots names the lead component of each
  // before the second component of any.
  const allowed = archetype.slots.filter((s) => slots.includes(s.id))
  const depth = Math.max(0, ...allowed.map((s) => s.allow.length))
  for (let i = 0; i < depth; i++) {
    for (const s of allowed) {
      const name = s.allow[i]
      if (name !== undefined) add(name, s.id)
    }
  }

  // Words the archetype and its slots already explain say nothing new about components.
  const explained = (t: string): boolean =>
    archetypeScorer.has(archetypeAt, t) || slots.some((s) => slotWords.get(s)?.has(t))
  const leftover = terms.filter((t) => !explained(t))
  // A suggestion needs the word in the component's name. Description text matches too
  // loosely ("three plans" would suggest every component whose docs count to three); it only
  // ranks the name matches.
  const named = (name: string, t: string): boolean => componentNames.get(name)?.has(t) === true
  const suggestions = COMPONENTS.map((c, i) => ({
    name: c.name,
    score: round(componentScorer.score(i, leftover)),
  }))
    .filter((c) => !used.has(c.name) && leftover.some((t) => named(c.name, t)))
    .sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .slice(0, 3)
  for (const s of suggestions) add(s.name)

  const unmatched = leftover
    .filter((t) => !components.some((c) => named(c.name, t)))
    .slice(0, MAX_UNMATCHED)

  const result = {
    archetype: archetype.id,
    score,
    slots,
    components,
    blocks: archetype.blocks,
    unmatched,
    rules: {
      layout: archetype.layout,
      states: archetype.states,
      mobile: archetype.mobile,
      a11y: archetype.a11y,
      antiPatterns: archetype.antiPatterns,
    },
  }
  const output = format === 'view' ? renderView(slots) : renderCv(brief, result)
  return { ...result, format, output }
}
