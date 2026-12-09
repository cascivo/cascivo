import { defineCatalog, defineMessages } from '@cascivo/i18n'

/*
 * Chart strings that are not in `builtin.charts` yet. They share its `cascade.charts`
 * namespace, so moving them into `@cascivo/i18n` later keeps every key, and an adopter
 * translates them the usual way: `defineCatalog(chartMessages, locale, { … })`.
 *
 * One `@__PURE__` call with de registered inside it, like `builtin`'s `defineBuiltin`: a
 * bundle that never renders the string drops the module, de catalog included.
 */
export const chartMessages = /* @__PURE__ */ (() => {
  const messages = defineMessages('cascade.charts', {
    /** Fallback-table caption suffix when `decimate` left rows out. */
    decimatedRows: '{shown} of {total} points',
  })
  defineCatalog(messages, 'de', { decimatedRows: '{shown} von {total} Punkten' })
  return messages
})()
