import { defineConfig } from 'vite-plus'
import { MINIFY } from '../../scripts/build/minify.ts'

export default defineConfig({
  build: {
    /*
     * Two entries, and `./builtin.js` external to the index. Bundled into index.js, the
     * `export * as builtin` namespace became an object literal of getters, which no downstream
     * bundler can tree-shake, so every component paid for every component's strings (6.8 KB
     * gz). Kept external, index.js re-exports the module (`import * as … from './builtin.js'`)
     * and `builtin.<namespace>` member access shakes per namespace in the adopter's bundle.
     */
    lib: {
      entry: { index: './src/index.ts', builtin: './src/builtin.ts' },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    rollupOptions: {
      // `chunkFileNames`: the shared messages chunk follows the family's .js convention.
      output: { minify: MINIFY, chunkFileNames: '[name]-[hash].js' },
      // Subpath-AWARE externals. Exact strings miss subpath imports like
      // `@preact/signals-react/runtime`; bundling those drags in CJS shims whose
      // `require()` crashes Next.js RSC prerendering. Harmless while a package built with
      // `vp pack` (which ignores this block); fatal the moment it builds with `vp build`.
      external: (id: string, importer?: string) =>
        [/^react($|\/)/, /^react-dom($|\/)/, /^@preact\/signals-react($|\/)/, /^@cascivo\//].some(
          (re) => re.test(id),
        ) ||
        (id === './builtin.js' && importer?.endsWith('/src/index.ts') === true),
    },
  },
  test: {
    environment: 'node',
  },
})
