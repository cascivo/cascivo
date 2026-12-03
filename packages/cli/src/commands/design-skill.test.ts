import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { designSkill, skillSourceDir } from './design-skill.js'

const REPO_SKILL = resolve(import.meta.dirname, '../../../../skills/cascivo-design')

const files = (dir: string, base = dir): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name), base) : [relative(base, join(dir, e.name))],
    )
    .sort()

let cwd: string
let logs: string[]

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'cv-skill-'))
  logs = []
  vi.spyOn(process, 'cwd').mockReturnValue(cwd)
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void logs.push(a.join(' ')))
})
afterEach(() => vi.restoreAllMocks())

describe('cascivo design skill', () => {
  it('finds the skill source', () => {
    expect(existsSync(join(skillSourceDir(), 'SKILL.md'))).toBe(true)
  })

  it('writes the skill to .claude/skills/cascivo-design by default', async () => {
    await designSkill([])
    const target = join(cwd, '.claude/skills/cascivo-design')
    expect(files(target)).toEqual(files(REPO_SKILL))
    expect(readFileSync(join(target, 'SKILL.md'), 'utf8')).toBe(
      readFileSync(join(REPO_SKILL, 'SKILL.md'), 'utf8'),
    )
    expect(logs.join('\n')).toContain('.claude/skills/cascivo-design')
  })

  it('--dir names the skills directory', async () => {
    await designSkill(['--dir', 'agent/skills'])
    expect(existsSync(join(cwd, 'agent/skills/cascivo-design/SKILL.md'))).toBe(true)
  })

  it('refuses to overwrite without --force, and replaces with it', async () => {
    const target = join(cwd, '.claude/skills/cascivo-design')
    mkdirSync(target, { recursive: true })
    writeFileSync(join(target, 'SKILL.md'), 'mine')
    writeFileSync(join(target, 'stale.md'), 'old')
    await expect(designSkill([])).rejects.toThrow(/--force/)
    expect(readFileSync(join(target, 'SKILL.md'), 'utf8')).toBe('mine')
    await designSkill(['--force'])
    expect(readFileSync(join(target, 'SKILL.md'), 'utf8')).not.toBe('mine')
    expect(existsSync(join(target, 'stale.md'))).toBe(false)
  })

  it('rejects a flag with no value', async () => {
    await expect(designSkill(['--dir'])).rejects.toThrow(/Usage/)
  })
})
