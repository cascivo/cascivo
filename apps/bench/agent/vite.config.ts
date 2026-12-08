import { defineConfig } from 'vite-plus'

export default defineConfig({
  run: {
    tasks: {
      test: {
        command: 'vp test',
        // livo-starter.test.ts re-packs packages/livo (pack-starter --check), which rewrites
        // that package's dist/ while this task also reads it. The rebuilt tree is a test
        // by-product, not an input: livo's own build task owns it.
        cache: { input: [{ auto: true }, '!../../../packages/livo/dist/**'] },
      },
    },
  },
})
