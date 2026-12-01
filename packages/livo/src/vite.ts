import type { Plugin } from 'vite'
import { classes } from '@cascivo/css'
import solid from 'vite-plugin-solid'
import { inlineClasses } from './inline-classes.ts'

/**
 * Vite preset for livo apps: Solid's JSX compiler (pinned to `solid-js/web`, the runtime
 * `@cascivo/livo` re-exports) plus the `@cascivo/css` class inliner, which turns static
 * `c.card.card` chains into string literals so the ~6 kB class map does not ship.
 */
export function livo(): Plugin[] {
  // Before the Solid transform so it sees plain string attributes.
  const inline: Plugin = {
    name: 'livo:classes',
    enforce: 'pre',
    transform(code, id) {
      if (!/\.[jt]sx?$/.test(id.split('?')[0] ?? '') || id.includes('/node_modules/')) return null
      const out = inlineClasses(code, classes)
      return out === undefined ? null : { code: out, map: null }
    },
  }
  return [inline, solid({ ssr: false, solid: { moduleName: 'solid-js/web' } })]
}
