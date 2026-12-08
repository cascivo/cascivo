import { defineConfig } from 'vite-plus'

export default defineConfig({
  run: {
    tasks: {
      build: {
        command: 'NEXT_TELEMETRY_DISABLED=1 next build',
        // `next build` writes .next/ and reads it back (traces, source maps) and rewrites
        // tsconfig's incremental buildinfo, so the task read and wrote its own outputs and
        // never cached. They are outputs, not inputs.
        cache: {
          input: [{ auto: true }, '!.next/**', '!tsconfig.tsbuildinfo', '!next-env.d.ts'],
        },
      },
    },
  },
})
