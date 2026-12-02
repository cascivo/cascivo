import { defineConfig } from 'vite-plus'
import { MINIFY } from '../../scripts/build/minify.ts'

export default defineConfig({
  build: {
    lib: {
      entry: { index: './src/index.ts' },
      formats: ['es'],
    },
    rollupOptions: {
      output: { minify: MINIFY },
      // `playwright` is an optional peer: only `check` and `see` drive a browser, and a
      // bundled copy would put a browser driver in the install of an agent that only plans.
      // Subpath-aware, like every external in this repo.
      external: [/^node:/, /^playwright($|\/)/, /^@cascivo\//],
    },
  },
  test: {
    // A Node library: nothing here touches a DOM in-process (the browser is Playwright's).
    environment: 'node',
  },
})
