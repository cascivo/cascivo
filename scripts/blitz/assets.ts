/**
 * cascivo-blitz reads two JSON files that live in npm packages (the `design check` spec and the
 * token catalogue). A crate published to crates.io cannot `include_str!` a path outside its own
 * directory, so a copy is vendored under `crates/cascivo-blitz/assets/`. This is the one source
 * of truth for that mapping: `pnpm blitz-assets:generate` writes it, and
 * `scripts/checks/blitz-assets.test.ts` fails when the copy drifts.
 */
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))

export const BLITZ_ASSETS: { from: string; to: string }[] = [
  { from: 'packages/design/src/check/spec.json', to: 'crates/cascivo-blitz/assets/spec.json' },
  { from: 'packages/tokens/tokens.json', to: 'crates/cascivo-blitz/assets/tokens.json' },
]

export function syncBlitzAssets(): void {
  for (const a of BLITZ_ASSETS) {
    mkdirSync(dirname(root + a.to), { recursive: true })
    copyFileSync(root + a.from, root + a.to)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) syncBlitzAssets()
