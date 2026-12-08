// The registry entry shape the docs read. Import-free (types only, plus the category list from
// category-head) so vite.config.ts, the per-component loader and the slim index can share it
// without pulling the 1.6 MB registry.json into a chunk.
import type { Category } from './category-head'

export type { Category }

export interface PropMeta {
  name: string
  type: string
  required: boolean
  default?: string
  description?: string
  /** See `PropMeta.nameVisibility` in @cascivo/core — required on `label`/`ariaLabel`. */
  nameVisibility?: 'visible' | 'invisible'
}

export interface IntentAntiPattern {
  bad: string
  good?: string
  why: string
}

export interface IntentRelated {
  name: string
  relationship: string
  reason: string
}

export interface Intent {
  whenToUse?: string[]
  whenNotToUse?: string[]
  antiPatterns?: IntentAntiPattern[]
  related?: IntentRelated[]
  a11yRationale?: string
}

export type ContractTier = 'static' | 'native' | 'behaviour'
export type ClientJs = 'none' | 'enhancement' | 'required'

/** The markup anatomy, reduced to what the docs list: element names per part. */
export interface Anatomy {
  root: string[]
  parts: { name: string; elements: string[] }[]
}

export interface ComponentMeta {
  name: string
  description: string
  category: Category
  states: string[]
  variants: string[]
  sizes: string[]
  props: PropMeta[]
  tokens: string[]
  accessibility: {
    role: string
    wcag: string
    keyboard: string[]
    apgPattern?: string
    reducedMotion?: boolean
    forcedColors?: boolean
  }
  examples: { title: string; code: string; description?: string }[]
  dependencies: string[]
  tags: string[]
  intent?: Intent
  clientJs?: ClientJs
  contractTier?: ContractTier
  anatomy?: Anatomy
}

export type EntryType = 'component' | 'layout' | 'block' | 'chart' | 'section' | 'flow' | 'editor'

export interface RegistryEntry {
  name: string
  type?: EntryType
  description: string
  category: Category
  version: string
  files: string[]
  dependencies: string[]
  tags: string[]
  meta: ComponentMeta
}

/** One registry entry as the docs nav, search, SEO and index pages need it (`virtual:cascivo-docs-index`). */
export interface DocsIndexEntry {
  name: string
  type: EntryType
  category: Category
  /** Display name (`meta.name`). */
  title: string
  /** `meta.description`. */
  description: string
  tags: string[]
}
