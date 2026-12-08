import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite-plus'

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')

export default defineConfig({
  // The shebang comes from the bundler banner rather than a post-build rewrite of
  // dist/index.mjs: that rewrite read and wrote a declared output, so the task never cached.
  pack: { banner: '#!/usr/bin/env node' },
  run: {
    tasks: {
      build: {
        command: [
          'vp pack --minify',
          'node scripts/write-cmdspec.mjs',
          'node scripts/copy-skill.mjs',
          "node -e \"const fs=require('fs');fs.mkdirSync('dist/generated',{recursive:true});fs.copyFileSync('src/generated/audit-contract.json','dist/generated/audit-contract.json');fs.chmodSync('dist/index.mjs',0o755)\"",
        ],
        // copy-skill rm's and re-copies dist/skills, so dist/ is read and written by the task
        // itself; it is output, never input.
        cache: { input: [{ auto: true }, '!dist/**'] },
      },
    },
  },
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
