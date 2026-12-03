import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The published copy (dist/skills, written by scripts/copy-skill.mjs at build) must equal
// the source of truth. Skipped before the first build; `pnpm ready` builds before testing.
const SOURCE = resolve(import.meta.dirname, '../../../../skills/cascivo-design')
const SHIPPED = resolve(import.meta.dirname, '../../dist/skills/cascivo-design')

const tree = (dir: string): Record<string, string> =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => {
        const file = join(e.parentPath, e.name)
        return [relative(dir, file), readFileSync(file, 'utf8')]
      }),
  )

describe('shipped cascivo-design skill', () => {
  it.skipIf(!existsSync(SHIPPED))('equals skills/cascivo-design', () => {
    expect(tree(SHIPPED)).toEqual(tree(SOURCE))
  })
})
