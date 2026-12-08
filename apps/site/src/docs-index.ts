import { docsIndex } from 'virtual:cascivo-docs-index'
import type { DocsIndexEntry } from './registry-types'

export { docsIndex }
export type { DocsIndexEntry }

const byName = new Map(docsIndex.map((e) => [e.name, e]))

/** The index entry for a registry slug (case-insensitive, like the old `getComponent`). */
export function findIndexEntry(name: string): DocsIndexEntry | undefined {
  return byName.get(name.toLowerCase())
}
