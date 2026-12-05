/**
 * Writes `fixture.check.json`: what `cascivo design check` (TypeScript, Playwright Chromium,
 * axe-core) reports on `fixture.html`. `tests/audit.rs` holds the native audit to it.
 *
 * Run from the repo root after `pnpm install`, when the fixture or the TS rules change:
 *   node --experimental-strip-types crates/cascivo-blitz/tests/audit/generate.ts
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { check } from '../../../../packages/design/src/check/index.ts'

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url))
const result = await check(here('fixture.html'))
const out = { ...result, target: 'fixture.html' }
writeFileSync(here('fixture.check.json'), `${JSON.stringify(out, null, 2)}\n`)
console.log(`score ${result.score.total}, ${result.findings.length} findings`)
