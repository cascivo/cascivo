import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite-plus'
import solid from 'vite-plugin-solid'

export default defineConfig({
  plugins: [solid({ ssr: false })],
  // Source alias: the css package's root export is `dist/`, which a fresh checkout has not built.
  resolve: {
    conditions: ['browser'],
    alias: { '@cascivo/css': fileURLToPath(new URL('../css/src/index.ts', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'bench/**/*.test.ts'],
    server: { deps: { inline: [/solid-js/] } },
  },
})
