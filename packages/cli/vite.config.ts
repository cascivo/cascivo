import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite-plus'

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')

export default defineConfig({
  resolve: {
    alias: {
      '@cascivo/registry': resolve(root, 'packages/registry/src/index.ts'),
      '@cascivo/design': resolve(root, 'packages/design/src/index.ts'),
      '@cascivo/app/vite': resolve(root, 'packages/app/src/vite.ts'),
    },
  },
  build: {
    lib: {
      entry: './src/index.ts',
      formats: ['es'],
      fileName: 'index',
    },
    rollupOptions: {
      external: [/^node:/, '@cascivo/registry'],
    },
  },
  test: {
    environment: 'node',
  },
})
