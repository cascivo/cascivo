// The cascivo-design skill ships inside this package so `cascivo design skill` works offline
// and matches the installed version. skills/cascivo-design stays the single source of truth;
// this copy is a build artifact (guarded by src/commands/design-skill.shipped.test.ts).
import { cpSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const source = resolve(import.meta.dirname, '../../../skills/cascivo-design')
const dest = resolve(import.meta.dirname, '../dist/skills/cascivo-design')
rmSync(dest, { recursive: true, force: true })
cpSync(source, dest, { recursive: true })
