import { defineConfig } from 'vite-plus'

export default defineConfig({
  run: {
    tasks: {
      build: {
        command: 'node scripts/build-payload.ts',
        // .llms/ is the payload this task writes (it clears and rewrites the chunk tree), so
        // it is output, not input.
        cache: { input: [{ auto: true }, '!.llms/**', '!llms.txt'] },
      },
    },
  },
})
