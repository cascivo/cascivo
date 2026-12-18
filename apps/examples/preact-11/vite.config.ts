import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite-plus'
import { cascivoRepoScopedName } from '../../../scripts/contract/scoped-name.ts'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const root = resolve(__dirname, '../../..')
const preact = (sub: string) => resolve(__dirname, 'node_modules/preact', sub)

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/setup.ts'],
    // node_modules code is not aliased by default; the signals-react bridge imports `react`.
    server: { deps: { inline: [/@preact\/signals/, /@cascivo\//] } },
  },
  server: { port: 4181, strictPort: true },
  build: {
    // The module-preload polyfill is an inline script; modern targets do not need it.
    modulePreload: { polyfill: false },
    // Keep CSS in files: `style-src 'self'` forbids <style> tags.
    cssCodeSplit: false,
    assetsInlineLimit: 0,
  },
  css: { modules: { generateScopedName: cascivoRepoScopedName } },
  resolve: {
    alias: {
      '@cascivo/core/pure': resolve(root, 'packages/core/src/pure.ts'),
      '@cascivo/core': resolve(root, 'packages/core/src/index.ts'),
      '@cascivo/i18n': resolve(root, 'packages/i18n/src/index.ts'),
      '@cascivo/react': resolve(root, 'packages/react/src/index.ts'),
      // The documented react -> preact/compat alias (docs/USING-WITH-PREACT.md).
      // signals-react's runtime pulls useSyncExternalStore from this CJS shim, which require()s the
      // real `react`; vitest externalises it, so point it at compat (the bundler already would).
      'use-sync-external-store/shim/index.js': preact('compat'),
      'react/jsx-runtime': preact('jsx-runtime'),
      'react/jsx-dev-runtime': preact('jsx-runtime'),
      'react-dom/test-utils': preact('test-utils'),
      'react-dom/client': preact('compat/client'),
      'react-dom': preact('compat'),
      react: preact('compat'),
    },
    dedupe: ['preact', '@preact/signals-core'],
  },
})
