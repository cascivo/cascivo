import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { init } from './index.ts'
import { renderDesignMd, THEME_NAMES } from './render.ts'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cascivo-design-init-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

/** The `key:` lines at column 0 of the front matter, in order. */
function topLevelKeys(md: string): string[] {
  const [, front = ''] = md.split('---\n')
  return front
    .split('\n')
    .filter((line) => /^[a-z]/.test(line))
    .map((line) => line.slice(0, line.indexOf(':')))
}

/** The indented `key: value` pairs under one top-level key. */
function group(md: string, key: string): string[] {
  const [, front = ''] = md.split('---\n')
  const lines = front.split('\n')
  const start = lines.indexOf(`${key}:`)
  const out: string[] = []
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith(' ')) break
    out.push(line.trim())
  }
  return out
}

describe('renderDesignMd', () => {
  it('knows the twelve themes', () => {
    expect(THEME_NAMES).toHaveLength(12)
    expect(THEME_NAMES).toEqual(expect.arrayContaining(['light', 'dark', 'brutalist']))
  })

  it.each(THEME_NAMES)('%s: front matter has the spec keys, between two --- lines', (theme) => {
    const md = renderDesignMd(theme)
    expect(md.startsWith('---\n')).toBe(true)
    expect(md.split('\n').filter((l) => l === '---')).toHaveLength(2)
    expect(topLevelKeys(md)).toEqual([
      'version',
      'name',
      'description',
      'colors',
      'typography',
      'rounded',
      'spacing',
      'motion',
    ])
    expect(group(md, 'colors').some((l) => l.startsWith('primary: "'))).toBe(true)
  })

  it.each(THEME_NAMES)('%s: values use the formats the spec allows', (theme) => {
    const md = renderDesignMd(theme)
    const dimension = /^"-?[\d.]+(px|em|rem)"$/
    for (const key of ['rounded', 'spacing']) {
      for (const line of group(md, key)) {
        expect(line.slice(line.indexOf(': ') + 2), line).toMatch(dimension)
      }
    }
    for (const line of group(md, 'colors')) {
      expect(line, line).toMatch(/: "(oklch|rgb|hsl|color-mix)\(.+\)"$|: "#[0-9a-f]{3,8}"$/i)
    }
    for (const line of group(md, 'typography').filter((l) => l.startsWith('fontSize'))) {
      expect(line.slice(10), line).toMatch(dimension)
    }
    for (const line of group(md, 'motion').filter((l) => l.startsWith('duration'))) {
      expect(line, line).toMatch(/^duration: "\d+ms"$/)
    }
    // Resolved values only: a tool reading this file has no stylesheet to resolve against.
    expect(md.split('---\n')[1]).not.toContain('var(')
  })

  it('puts the sections in spec order, once each, ending in the do and don’t list', () => {
    const md = renderDesignMd('light')
    const headings = md.split('\n').filter((l) => l.startsWith('## '))
    expect(headings).toEqual([
      '## Overview',
      '## Colors',
      '## Typography',
      '## Layout',
      '## Elevation & Depth',
      '## Shapes',
      '## Motion',
      "## Do's and Don'ts",
    ])
    expect(md.trimEnd().split('\n').at(-1)).toMatch(/^- Don’t /)
  })

  it('bans the AI tells by name', () => {
    const md = renderDesignMd('light')
    for (const tell of [
      'three identical icon cards',
      'eyebrow',
      'fade-and-slide',
      'hard-code colours',
      'raw `px`',
    ]) {
      expect(md, tell).toContain(tell)
    }
  })

  it.each(THEME_NAMES)('%s: stays under 2k tokens', (theme) => {
    // Three characters per token is a high estimate for YAML and prose alike.
    expect(Math.ceil(renderDesignMd(theme).length / 3)).toBeLessThanOrEqual(2000)
  })

  it('differs between themes and names the one it was given', () => {
    expect(renderDesignMd('dark')).not.toBe(renderDesignMd('light'))
    expect(renderDesignMd('dark')).toContain('name: "cascivo dark"')
  })
})

describe('init', () => {
  it('writes DESIGN.md for the light theme by default', async () => {
    const result = await init({ cwd: dir })
    expect(result).toEqual({ path: join(dir, 'DESIGN.md'), written: true, theme: 'light' })
    expect(readFileSync(result.path, 'utf8')).toBe(renderDesignMd('light'))
  })

  it('never overwrites without force, even for another theme', async () => {
    const path = join(dir, 'DESIGN.md')
    writeFileSync(path, 'mine')
    expect(await init({ cwd: dir, theme: 'dark' })).toEqual({ path, written: false, theme: 'dark' })
    expect(readFileSync(path, 'utf8')).toBe('mine')
  })

  it('overwrites with force', async () => {
    const path = join(dir, 'DESIGN.md')
    writeFileSync(path, 'mine')
    expect((await init({ cwd: dir, theme: 'dark', force: true })).written).toBe(true)
    expect(readFileSync(path, 'utf8')).toBe(renderDesignMd('dark'))
  })

  it('is idempotent: a forced re-run writes the same bytes', async () => {
    await init({ cwd: dir, theme: 'warm' })
    const first = readFileSync(join(dir, 'DESIGN.md'), 'utf8')
    expect((await init({ cwd: dir, theme: 'warm' })).written).toBe(false)
    await init({ cwd: dir, theme: 'warm', force: true })
    expect(readFileSync(join(dir, 'DESIGN.md'), 'utf8')).toBe(first)
  })

  it('rejects an unknown theme before touching the directory', async () => {
    await expect(init({ cwd: dir, theme: 'neon' })).rejects.toThrow(/Unknown theme "neon".*light/)
    await expect(init({ cwd: join(dir, 'missing'), theme: 'neon' })).rejects.toThrow(
      /Unknown theme/,
    )
  })
})
