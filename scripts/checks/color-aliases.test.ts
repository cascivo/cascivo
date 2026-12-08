/**
 * Overlapping colour names (#344): overriding the canonical token must re-theme every alias.
 *
 * `bg`/`background`, `text`/`foreground` and friends are one colour under two names. Each
 * alias is declared as exactly `var(<canonical>)`, in `@cascivo/tokens` on `:root, [data-theme]`
 * (so a custom theme that sets only canonical names gets them, scoped themes included) and in
 * every shipped theme. A theme that gave an alias its own literal would silently keep its colour
 * when an adopter overrides the canonical one; that is the bug this guards.
 *
 * The map lives in `scripts/tokens/color-aliases.mjs`. Run: `pnpm meta:check`.
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { COLOR_ALIASES, INDEPENDENT_COLORS } from '../tokens/color-aliases.mjs'

const ROOT = join(import.meta.dirname, '../..')
const TOKENS = join(ROOT, 'packages/tokens/src/index.css')
const THEMES = join(ROOT, 'packages/themes/src')
const ALIASES: Record<string, string> = COLOR_ALIASES
const SENTINEL = 'oklch(0.5 0.1 123)'

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Drop `@supports (…) { & { … } }` upgrades: the static declaration before each is the baseline. */
function stripSupports(css: string): string {
  let out = css
  for (let i = out.indexOf('@supports'); i !== -1; i = out.indexOf('@supports')) {
    let j = out.indexOf('{', i) + 1
    for (let depth = 1; depth > 0; j++) depth += out[j] === '{' ? 1 : out[j] === '}' ? -1 : 0
    out = out.slice(0, i) + out.slice(j)
  }
  return out
}

/** Every `--cascivo-*` declaration in source order; a later one wins. */
function declarations(css: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const m of stripSupports(stripComments(css)).matchAll(/(--cascivo-[a-z0-9-]+)\s*:([^;]+);/g))
    map.set(m[1]!, m[2]!.trim().replace(/\s+/g, ' '))
  return map
}

/** Substitute `var(--x)` references until none resolve further; throws on a cycle. */
function resolve(name: string, decls: Map<string, string>, seen: string[] = []): string {
  if (seen.includes(name)) throw new Error(`var() cycle: ${[...seen, name].join(' -> ')}`)
  const value = decls.get(name)
  if (value === undefined) return `var(${name})`
  return value.replace(/var\(\s*(--cascivo-[a-z0-9-]+)\s*\)/g, (_, ref: string) =>
    resolve(ref, decls, [...seen, name]),
  )
}

const tokenDecls = declarations(readFileSync(TOKENS, 'utf8'))
const themeFiles = readdirSync(THEMES)
  .filter((f) => f.endsWith('.css'))
  .map((f) => ({ file: f, decls: declarations(readFileSync(join(THEMES, f), 'utf8')) }))
  .filter((t) => [...t.decls.keys()].filter((k) => k.startsWith('--cascivo-color-')).length > 20)

test('the alias map is well formed', () => {
  assert.ok(
    themeFiles.length >= 13,
    `expected the twelve-plus shipped themes, found ${themeFiles.length}`,
  )
  for (const [alias, canonical] of Object.entries(ALIASES)) {
    assert.notEqual(alias, canonical)
    assert.ok(
      !(canonical in ALIASES),
      `${canonical} is itself an alias; point ${alias} at the root`,
    )
    assert.ok(!(alias in INDEPENDENT_COLORS), `${alias} is listed as both alias and independent`)
  }
})

test('@cascivo/tokens declares every alias as var(canonical) on :root, [data-theme]', () => {
  const css = stripComments(readFileSync(TOKENS, 'utf8'))
  const block = [...css.matchAll(/:root,\s*\[data-theme\]\s*\{([^}]*)\}/g)]
    .map((m) => m[1]!)
    .find((b) => b.includes('--cascivo-color-bg:'))
  assert.ok(block, 'no `:root, [data-theme]` alias block in packages/tokens/src/index.css')
  const decls = declarations(block)
  for (const [alias, canonical] of Object.entries(ALIASES))
    assert.equal(decls.get(alias), `var(${canonical})`, `${alias} in @cascivo/tokens`)
})

test('every theme declares each alias only as var(canonical), and sets the canonical itself', () => {
  const bad: string[] = []
  for (const { file, decls } of themeFiles) {
    for (const [alias, canonical] of Object.entries(ALIASES)) {
      const value = decls.get(alias)
      if (value !== undefined && value !== `var(${canonical})`)
        bad.push(`${file}: ${alias}: ${value}`)
      if (!decls.has(canonical) && !tokenDecls.has(canonical))
        bad.push(`${file}: ${canonical} unset`)
    }
  }
  assert.deepEqual(bad, [])
})

test('no theme has a var() cycle among its colour tokens', () => {
  for (const { file, decls } of themeFiles) {
    const merged = new Map([...tokenDecls, ...decls])
    for (const name of merged.keys())
      if (name.startsWith('--cascivo-color-'))
        assert.doesNotThrow(() => resolve(name, merged), `${file}: ${name}`)
  }
})

test('overriding only the canonical token changes every alias (each theme, and tokens alone)', () => {
  const scopes = [{ file: '@cascivo/tokens only', decls: new Map<string, string>() }, ...themeFiles]
  for (const { file, decls } of scopes) {
    for (const [alias, canonical] of Object.entries(ALIASES)) {
      // The adopter's override is the last declaration for the canonical name.
      const merged = new Map([...tokenDecls, ...decls, [canonical, SENTINEL]])
      assert.equal(resolve(alias, merged), SENTINEL, `${file}: ${alias} ignores ${canonical}`)
    }
  }
})
