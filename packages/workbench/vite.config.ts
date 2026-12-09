import { defineConfig } from 'vite-plus'

export default defineConfig({
  run: {
    tasks: {
      test: {
        command: 'vp test',
        // Vite's dep optimizer writes node_modules/.vite/deps_temp_* and reads it back during
        // the run; that scratch tree is not an input.
        cache: { input: [{ auto: true }, '!node_modules/.vite/**'] },
      },
    },
  },
})
