import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, it } from 'node:test'

const ROOT = join(import.meta.dirname, '../..')
const ALLOWED_KEYS = new Set([
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
])
const TIMING =
  /\buse\b[^.\n]{0,70}\b(?:when|for|before|after)\b|\bwhen\s+(?:the\s+)?(?:user|you)\b/i

interface Field {
  value: string
  continuation: string[]
}

export function skillErrors(
  directory: string,
  source: string,
  references: readonly string[] = [],
  filePath?: string,
): string[] {
  const errors: string[] = []
  const lines = source.split(/\r?\n/)
  if (lines[0] !== '---') return ['missing opening frontmatter delimiter']
  const end = lines.findIndex((line, index) => index > 0 && line === '---')
  if (end === -1) return ['missing closing frontmatter delimiter']
  const fields = new Map<string, Field>()
  let current: Field | undefined
  for (const line of lines.slice(1, end)) {
    const match = /^([A-Za-z][A-Za-z0-9_-]*):(?:\s*(.*))?$/.exec(line)
    if (match) {
      const key = match[1]!
      current = { value: match[2] ?? '', continuation: [] }
      fields.set(key, current)
      if (!ALLOWED_KEYS.has(key)) errors.push(`unknown frontmatter key "${key}"`)
    } else if (/^\s+\S/.test(line) && current) {
      current.continuation.push(line.trim())
    } else if (line.trim() !== '' && !line.trimStart().startsWith('#')) {
      errors.push(`invalid frontmatter line "${line}"`)
    }
  }
  const name = fields.get('name')?.value.trim() ?? ''
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) {
    errors.push('name must be 1–64 lowercase alphanumeric segments separated by hyphens')
  }
  if (name !== directory) errors.push(`name "${name}" does not match directory "${directory}"`)
  const descriptionField = fields.get('description')
  const description = descriptionField
    ? [descriptionField.value.replace(/^[>|][+-]?$/, ''), ...descriptionField.continuation]
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    : ''
  if (description.length === 0) errors.push('description is required')
  if (description.length > 1024) errors.push('description exceeds 1024 characters')
  if (description.length > 0 && description.length < 40) {
    errors.push('description must explain the skill purpose')
  }
  if (description.length > 0 && !TIMING.test(description)) {
    errors.push('description must say when to use the skill')
  }
  const body = lines.slice(end + 1).join('\n')
  if (lines.length - end - 1 > 500) errors.push('SKILL.md exceeds 500 lines')
  for (const reference of references) {
    if (!body.includes(reference))
      errors.push(`reference "${reference}" is not linked from SKILL.md`)
  }
  for (const match of body.matchAll(/\[[^\]]*\]\(([^)]+\.md)(?:#[^)]*)?\)/g)) {
    const target = match[1]!
    if (/^(?:https?:|#)/.test(target)) continue
    const base = dirname(filePath ?? join(ROOT, 'skills', directory, 'SKILL.md'))
    if (!existsSync(resolve(base, target))) {
      errors.push(`local reference "${target}" does not exist`)
    }
  }
  return errors
}

function skillFiles(root: string): string[] {
  if (!existsSync(root)) return []
  return readdirSync(root).flatMap((entry) => {
    const file = join(root, entry, 'SKILL.md')
    return existsSync(file) && statSync(file).isFile() ? [file] : []
  })
}

describe('skills:check fixtures', () => {
  const valid = `---
name: example-skill
description: Build an example integration with the CLI. Use when the user asks for an example integration.
---

# Example

Read \`references/detail.md\` only when needed.
`

  it('accepts focused metadata and progressive disclosure', () => {
    assert.deepEqual(skillErrors('example-skill', valid, ['references/detail.md']), [])
  })

  it('rejects invalid names, missing timing, unknown keys and unlinked references', () => {
    const source = valid
      .replace('name: example-skill', 'name: Example_Skill\nunknown: true')
      .replace(/description:.*/, 'description: Build things.')
      .replace('`references/detail.md`', '`references/other.md`')
    const errors = skillErrors('example-skill', source, ['references/detail.md'])
    assert.ok(errors.some((error) => error.includes('lowercase')))
    assert.ok(errors.some((error) => error.includes('does not match')))
    assert.ok(errors.some((error) => error.includes('unknown frontmatter')))
    assert.ok(errors.some((error) => error.includes('when to use')))
    assert.ok(errors.some((error) => error.includes('not linked')))
  })

  it('rejects missing frontmatter and oversized metadata/body', () => {
    assert.ok(skillErrors('example-skill', '# No metadata').length > 0)
    const long = valid.replace(/description:.*/, `description: ${'x'.repeat(1025)}`)
    assert.ok(skillErrors('example-skill', long).some((error) => error.includes('1024')))
    assert.ok(
      skillErrors('example-skill', valid + '\n'.repeat(501)).some((error) => error.includes('500')),
    )
  })
})

describe('skills:check repository', () => {
  it('passes every public and internal skill', () => {
    const failures: string[] = []
    for (const file of [
      ...skillFiles(join(ROOT, 'skills')),
      ...skillFiles(join(ROOT, '.claude/skills')),
    ]) {
      const directory = dirname(file).split('/').pop()!
      const referenceRoot = join(dirname(file), 'references')
      const references = existsSync(referenceRoot)
        ? readdirSync(referenceRoot)
            .filter((entry) => entry.endsWith('.md'))
            .map((entry) => `references/${entry}`)
        : []
      for (const error of skillErrors(directory, readFileSync(file, 'utf8'), references, file)) {
        failures.push(`${relative(ROOT, file)}: ${error}`)
      }
    }
    assert.deepEqual(failures, [])
  })
})
