/**
 * Tokens a project declares for itself in the YAML front matter of its `DESIGN.md`.
 *
 * `check` holds a page to the cascivo scales; a project that chose its own accent or type
 * step and wrote it down has not gone off the scale, it has extended it. This reads those
 * values as text only: the browser resolves them (any colour syntax, `rem`), not this file.
 */

/** One declared value, still as the CSS text the file held. */
export interface DeclaredValue {
  /** Path in the front matter, e.g. `colors.accent`. */
  name: string
  value: string
}

/** Declared values per scale, unresolved. */
export interface Declared {
  color: DeclaredValue[]
  space: DeclaredValue[]
  text: DeclaredValue[]
  radius: DeclaredValue[]
}

/** A file is a payload this package did not write: cap what one can make the page resolve. */
const MAX_VALUES = 400
const MAX_VALUE_LENGTH = 200

const GROUPS: Readonly<Record<string, keyof Declared>> = {
  colors: 'color',
  spacing: 'space',
  rounded: 'radius',
}

function unquote(raw: string): string | undefined {
  const text = raw.trim()
  if (text === '') return undefined
  if (text.startsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(text)
      return typeof parsed === 'string' ? parsed : undefined
    } catch {
      return undefined
    }
  }
  if (text.startsWith("'") && text.endsWith("'") && text.length >= 2) return text.slice(1, -1)
  // A bare scalar ends at a YAML comment.
  return text.replace(/\s+#.*$/, '')
}

/**
 * The tokens in a DESIGN.md's front matter: `colors`, `spacing`, `rounded` and each
 * `typography.<step>.fontSize`.
 *
 * Reads the subset of YAML that DESIGN.md uses (nested maps of scalars, two-space indent).
 * A file without front matter, or a line that does not fit, declares nothing: never throws.
 */
export function parseDesignMd(source: string): Declared {
  const out: Declared = { color: [], space: [], text: [], radius: [] }
  const lines = source.replace(/^﻿/, '').split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return out
  const end = lines.indexOf('---', 1)
  if (end === -1) return out

  let total = 0
  const add = (scale: keyof Declared, name: string, raw: string): void => {
    const value = unquote(raw)
    if (value === undefined || value.length > MAX_VALUE_LENGTH || total >= MAX_VALUES) return
    total++
    out[scale].push({ name, value })
  }

  let top = ''
  let step = ''
  for (const line of lines.slice(1, end)) {
    const m = /^( *)("[^"]*"|'[^']*'|[\w.-]+):(.*)$/.exec(line)
    if (!m) continue
    const indent = (m[1] ?? '').length
    const key = (m[2] ?? '').replace(/^["']|["']$/g, '')
    const rest = m[3] ?? ''
    if (indent === 0) {
      top = key
      step = ''
    } else if (indent === 2) {
      step = key
      const scale = GROUPS[top]
      if (scale) add(scale, `${top}.${key}`, rest)
    } else if (indent === 4 && top === 'typography' && key === 'fontSize') {
      add('text', `typography.${step}.fontSize`, rest)
    }
  }
  return out
}
