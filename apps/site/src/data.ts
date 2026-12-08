import registryJson from '../../../registry.json'
import type { RegistryEntry } from './registry-types'

// The full registry (1.6 MB raw). Only the pages that genuinely need every entry's detail
// (API and keyboard references, the accessibility guides) import this, and only from lazy
// chunks; nav, search, SEO and the component pages use the slim index (`docs-index.ts`) and
// the per-component JSON (`component-data.ts`).
export type {
  Category,
  ComponentMeta,
  EntryType,
  Intent,
  IntentAntiPattern,
  IntentRelated,
  PropMeta,
  RegistryEntry,
} from './registry-types'
export { CATEGORY_LABELS, CATEGORY_ORDER } from './category-head'

export const components: RegistryEntry[] = (
  registryJson as unknown as { components: RegistryEntry[] }
).components

export function getComponent(name: string): RegistryEntry | undefined {
  const target = name.toLowerCase()
  return components.find((c) => c.name.toLowerCase() === target)
}
