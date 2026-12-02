/** One region of a page, top to bottom. `plan()` fills it from the components in `allow`. */
export interface ArchetypeSlot {
  /** Stable id, e.g. `kpis`. Shared across archetypes: the same slot plans the same way. */
  id: string
  /** Registry names (components, layouts, charts) that may fill the slot. */
  allow: readonly string[]
  /** `true` when the slot appears only if the brief asks for it. */
  optional?: boolean
}

/** What the page shows in each state it must handle. */
export interface ArchetypeStates {
  empty: string
  loading: string
  error: string
}

/** A kind of page `plan()` can produce, e.g. a pricing page or a dashboard. */
export interface PageArchetype {
  /** Stable id, e.g. `pricing`. */
  id: string
  /** Human-readable name. */
  title: string
  /** When to choose this archetype. */
  description: string
  /** Words in a brief that point at this archetype. */
  keywords: readonly string[]
  /** The page frame: a registry layout name plus how content sits in it. */
  layout: string
  /** Regions of the page, in reading order. */
  slots: readonly ArchetypeSlot[]
  /** States the page must design for, beyond the happy path. */
  states: ArchetypeStates
  /** Rules for narrow screens. */
  mobile: readonly string[]
  /** Accessibility notes specific to this kind of page. */
  a11y: readonly string[]
  /** Mistakes to avoid: hand-written, plus the registry's own for the slot components. */
  antiPatterns: readonly string[]
  /** Registry page blocks that implement part of this page (`npx cascivo add <name>`). */
  blocks: readonly string[]
  /** A whole-page template for this archetype, when one ships. */
  template?: string
}

/** Where one page block lives. The three block sources, reconciled under one id. */
export interface BlockSource {
  /** Name to pass to `cascivo add`. */
  registry: string
  /** Source directory, relative to the repository root. */
  source: string
  /** Scaffold recipe under `packages/cli/recipes`, when the block has one. */
  recipe?: string
  /** Archetypes the block belongs to. */
  archetypes: readonly string[]
}
