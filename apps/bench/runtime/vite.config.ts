import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite-plus'

const root = fileURLToPath(new URL('../../..', import.meta.url))
const pkg = (path: string) => resolve(root, 'packages', path)

export default defineConfig({
  preview: { port: 4196, strictPort: true },
  server: { port: 4196, strictPort: true },
  resolve: {
    // Compile the components from SOURCE, not a possibly stale dist: the point of this bench
    // is that a source edit moves the numbers. Subpaths precede their bare package because a
    // string alias replaces by prefix ('@cascivo/core/pure' would become 'index.ts/pure').
    alias: {
      '@cascivo/core/pure': pkg('core/src/pure.ts'),
      '@cascivo/core': pkg('core/src/index.ts'),
      '@cascivo/i18n': pkg('i18n/src/index.ts'),
      '@cascivo/icons': pkg('icons/src/index.tsx'),
      '@cascivo/charts/sparkline': pkg('charts/src/sparkline.ts'),
      '@cascivo/charts': pkg('charts/src/index.ts'),
      '@cascivo/react/types': pkg('react/src/types.ts'),
      '@cascivo/react': pkg('react/src/index.ts'),
    },
  },
  test: {
    include: ['bench/**/*.test.ts'],
  },
})
