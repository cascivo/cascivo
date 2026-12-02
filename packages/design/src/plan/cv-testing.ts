// Test support: two ways to hold `.cv` text against the real grammar. Not shipped.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../../..', import.meta.url))

/** The `cascivo-html` binary, when a cargo build has left one. */
export const CV_BINARY: string | undefined = ['debug', 'release']
  .map((profile) => join(ROOT, 'target', profile, 'cascivo-html'))
  .find((path) => existsSync(path))

/** Run `cascivo-html check` on `cv`; the checker's message, or `''` when it is valid. */
export function cvCheck(cv: string): string {
  if (CV_BINARY === undefined) throw new Error('cascivo-html is not built')
  try {
    execFileSync(CV_BINARY, ['check', '-'], { input: cv, stdio: ['pipe', 'pipe', 'pipe'] })
    return ''
  } catch (error) {
    const stderr = (error as { stderr?: unknown }).stderr
    return String(stderr ?? error)
  }
}

/** Node names and aliases the `.cv` parser knows, read from its generated catalogue. */
export function cvNames(): Set<string> {
  const rust = readFileSync(join(ROOT, 'crates/cascivo-html/src/catalog_gen.rs'), 'utf8')
  const names = new Set<string>()
  for (const m of rust.matchAll(/^ {8}name: "([^"]+)",$/gm)) names.add(m[1] ?? '')
  for (const m of rust.matchAll(/^ {8}aliases: &\[([^\]]*)\],$/gm)) {
    for (const alias of (m[1] ?? '').matchAll(/"([^"]+)"/g)) names.add(alias[1] ?? '')
  }
  return names
}

/**
 * The grammar rules that do not need the binary: every line is a comment, a directive or a
 * known node; indents are two spaces and never jump more than one level; quotes are balanced.
 */
export function cvStructureErrors(cv: string, names: Set<string>): string[] {
  const errors: string[] = []
  let depth = 0
  cv.split('\n').forEach((line, i) => {
    if (line.trim() === '') return
    const at = `line ${i + 1}`
    const indent = line.length - line.trimStart().length
    const body = line.trim()
    if (body.startsWith('#')) return
    if (line.includes('\t') || indent % 2 !== 0) errors.push(`${at}: bad indent`)
    if (body.startsWith('@')) {
      if (indent !== 0) errors.push(`${at}: indented directive`)
      return
    }
    if (indent / 2 > depth + 1) errors.push(`${at}: indent jumps a level`)
    depth = indent / 2
    const name = (body.split(' ')[0] ?? '').replace(/^\d+x$/, '')
    if (!names.has(name)) errors.push(`${at}: unknown node "${name}"`)
    if ((body.match(/"/g) ?? []).length % 2 !== 0) errors.push(`${at}: unbalanced quote`)
  })
  return errors
}
