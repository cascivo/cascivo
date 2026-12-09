import { defineConfig } from 'vite-plus'

export default defineConfig({
  run: {
    tasks: {
      build: {
        command: 'storybook build',
        // storybook-static/ is the output; node_modules/.cache/storybook is the builder's own
        // scratch, read and rewritten on every run. Neither is an input.
        cache: { input: [{ auto: true }, '!storybook-static/**', '!node_modules/.cache/**'] },
      },
    },
  },
})
