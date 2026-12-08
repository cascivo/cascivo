import { defineConfig } from 'vite-plus'

export default defineConfig({
  run: {
    tasks: {
      build: {
        command: 'node scripts/build-content.mjs',
        // content/ is the script's own output: it rmSync's the tree and rewrites it, so
        // auto-tracking sees every file as read-and-written and refuses to cache the task.
        cache: { input: [{ auto: true }, '!content/**'] },
      },
    },
  },
})
