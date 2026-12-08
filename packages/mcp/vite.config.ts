import { defineConfig } from 'vite-plus'

export default defineConfig({
  run: {
    tasks: {
      build: {
        command: 'vp pack --minify && node scripts/postbuild.mjs',
        // postbuild copies data files into dist/ (and re-reads the entry to add a shebang),
        // so dist/ is both read and written: exclude it from input tracking to stay cacheable.
        cache: { input: [{ auto: true }, '!dist/**'] },
      },
    },
  },
  build: {
    lib: {
      entry: './src/index.ts',
      formats: ['es'],
      fileName: 'index',
    },
    rollupOptions: {
      // Keep runtime deps external — they are declared in package.json.
      external: [/^node:/, /^@modelcontextprotocol\//, /^@cascivo\//, 'zod'],
    },
  },
  test: {
    environment: 'node',
  },
})
