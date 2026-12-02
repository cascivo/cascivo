/** A kind of page `plan()` can produce, e.g. a pricing page or a dashboard. */
export interface PageArchetype {
  /** Stable id, e.g. `pricing`. */
  id: string
  /** Human-readable name. */
  title: string
  /** When to choose this archetype. */
  description: string
}

/** List every page archetype, in a stable order. */
export function catalogue(): readonly PageArchetype[] {
  throw new Error('@cascivo/design: catalogue() is not implemented')
}
