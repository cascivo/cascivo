import { defineConfig } from 'vite-plus'

export default defineConfig({
  run: {
    tasks: {
      build: {
        command: ['astro build', 'node scripts/assert-island-css.mjs'],
        // The shell's OLDPWD (set by any `cd` in the parent) leaked into the fingerprint and
        // missed the cache; it never changes what astro builds.
        cache: { untrackedEnv: ['OLDPWD'], input: [{ auto: true }, '!dist/**', '!.astro/**'] },
      },
    },
  },
})
