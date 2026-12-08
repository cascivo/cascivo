// Virtual modules served by the docs-data plugin (apps/site/vite.config.ts), built from
// registry.json by src/docs-index-build.ts.

declare module 'virtual:cascivo-docs-index' {
  /** Every registry entry, slimmed to what nav, SEO, search and the index pages read. */
  export const docsIndex: readonly import('./registry-types').DocsIndexEntry[]
}

declare module 'virtual:cascivo-docs-keywords' {
  /** Search keywords per registry slug (props, variants, sizes, aliases); search-only. */
  export const keywords: Readonly<Record<string, string>>
}
