export { createLocale, currentLocale } from './locale'
export type { LocaleStore } from './locale'
export { defineCatalog, defineMessages, t, translateKey } from './messages'
export { formatBytes, formatDate, formatList, formatNumber, formatRelativeTime } from './format'
export type { FormatBytesOptions } from './format'
// A namespace re-export, not an object, so `builtin.<namespace>` tree-shakes per namespace.
// The `.js` specifier is load-bearing: vite.config.ts keeps it external to the index entry,
// so the published index.js re-exports `./builtin.js` instead of inlining an object.
export * as builtin from './builtin.js'
export type { Message, MessageValue, PluralForms } from './types'
