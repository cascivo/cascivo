/** Drift gate: the JSON vendored into crates/cascivo-blitz/assets must equal its npm source. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { BLITZ_ASSETS } from '../blitz/assets.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

test('cascivo-blitz vendored assets match their source', () => {
  for (const a of BLITZ_ASSETS)
    assert.equal(
      readFileSync(root + a.to, 'utf8'),
      readFileSync(root + a.from, 'utf8'),
      `${a.to} is stale: run \`pnpm blitz-assets:generate\` and commit`,
    )
})
