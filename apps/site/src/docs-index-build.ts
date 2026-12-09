// Build-time projection of registry.json into the slim docs index (`virtual:cascivo-docs-index`)
// and the search keywords (`virtual:cascivo-docs-keywords`). Run by the docs-data plugin in
// vite.config.ts; import-free apart from types so the config can load it.
import type { DocsIndexEntry, RegistryEntry } from './registry-types'

/**
 * Naming aliases → registry slug: queries for names other libraries use surface
 * the cascivo equivalent (e.g. "flex"/"box" → Flex). Keyed by registry slug.
 */
export const SEARCH_ALIASES: Readonly<Record<string, string>> = {
  'layout/flex': 'flex hstack vstack row column inline cluster',
  'layout/columns': 'flex grid columns',
  'layout/auto-grid': 'grid responsive autogrid masonry',
  'layout/grid': 'grid flex',
  'layout/section': 'box container wrapper',
  'layout/center': 'box container center',
  'layout/spacer': 'gap space spacing divider',
}

export function buildDocsIndex(entries: readonly RegistryEntry[]): DocsIndexEntry[] {
  return entries.map((e) => ({
    name: e.name,
    type: e.type ?? 'component',
    category: e.category,
    title: e.meta.name,
    description: e.meta.description,
    tags: e.tags,
  }))
}

/** Extra search terms per slug: prop names, variants, sizes and naming aliases. */
export function buildSearchKeywords(entries: readonly RegistryEntry[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const e of entries) {
    const terms = [
      ...e.meta.props.map((p) => p.name),
      ...e.meta.variants,
      ...e.meta.sizes,
      SEARCH_ALIASES[e.name] ?? '',
    ]
      .filter(Boolean)
      .join(' ')
    if (terms) out[e.name] = terms
  }
  return out
}
