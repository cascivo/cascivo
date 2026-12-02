import { ARCHETYPES } from './archetypes.generated.ts'
import type { PageArchetype } from './types.ts'

export type { ArchetypeSlot, ArchetypeStates, BlockSource, PageArchetype } from './types.ts'

/**
 * List every page archetype, in a stable order. Each is at most 1 KB of JSON, so the whole
 * catalogue fits in a prompt.
 */
export function catalogue(): readonly PageArchetype[] {
  return ARCHETYPES
}
