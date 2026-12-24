/**
 * Export the token system as W3C Design Tokens (DTCG 2025.10), for Figma variables, Tokens
 * Studio, Style Dictionary, Terrazzo and any other tool that reads the standard.
 *
 *   dtcg/cascivo.tokens.json        every token; semantic → primitive links kept as aliases
 *   dtcg/themes/<theme>.tokens.json the tokens a theme changes, resolved for that theme
 *   dtcg/cascivo.resolver.json      base set + a `theme` modifier over the first-party themes
 *
 * Written to packages/tokens/dtcg (published) and apps/site/public/tokens/dtcg (served, so a
 * design tool can sync from a URL). Inputs are the generated catalogs, so run after
 * `catalog:generate` and `variants:generate` — `pnpm regen` does.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { aliasOf, convertValue, tokenKey, varTarget, type DtcgValue } from './dtcg.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT_DIRS = [join(ROOT, 'packages/tokens/dtcg'), join(ROOT, 'apps/site/public/tokens/dtcg')]

// Bundles and interop sheets are not selectable themes (same list as scripts/readme/generate.ts).
const NON_THEMES = new Set(['light-dark', 'tailwind', 'all', 'base'])

interface CatalogToken {
  name: string
  value: string
  layer: 'primitive' | 'semantic' | 'component'
  group: string
  resolvedDefault?: string | null
}

interface VariantToken {
  name: string
  group: string
  byTheme: Record<string, string>
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8')) as unknown
}

function parseCatalog(raw: unknown): CatalogToken[] {
  if (!isRecord(raw) || !Array.isArray(raw['tokens'])) {
    throw new Error('tokens.catalog.json: expected { tokens: [...] } — run `pnpm catalog:generate`')
  }
  return raw['tokens'].map((t: unknown, i) => {
    if (
      !isRecord(t) ||
      typeof t['name'] !== 'string' ||
      typeof t['value'] !== 'string' ||
      typeof t['group'] !== 'string' ||
      !['primitive', 'semantic', 'component'].includes(String(t['layer']))
    ) {
      throw new Error(`tokens.catalog.json: token #${i} is missing name/value/group/layer`)
    }
    return {
      name: t['name'],
      value: t['value'],
      group: t['group'],
      layer: t['layer'] as CatalogToken['layer'],
      resolvedDefault: typeof t['resolvedDefault'] === 'string' ? t['resolvedDefault'] : null,
    }
  })
}

function parseVariants(raw: unknown): { themes: string[]; tokens: VariantToken[] } {
  if (!isRecord(raw) || !Array.isArray(raw['themes']) || !Array.isArray(raw['tokens'])) {
    throw new Error(
      'tokens.variants.json: expected { themes, tokens } — run `pnpm variants:generate`',
    )
  }
  const themes = raw['themes'].filter((t): t is string => typeof t === 'string')
  const tokens = raw['tokens'].flatMap((t: unknown): VariantToken[] => {
    if (!isRecord(t) || typeof t['name'] !== 'string' || !isRecord(t['byTheme'])) return []
    const byTheme: Record<string, string> = {}
    for (const [k, v] of Object.entries(t['byTheme'])) if (typeof v === 'string') byTheme[k] = v
    return [
      { name: t['name'], group: typeof t['group'] === 'string' ? t['group'] : 'misc', byTheme },
    ]
  })
  return { themes, tokens }
}

type Tree = Record<string, Record<string, unknown>>

function put(tree: Tree, group: string, cssName: string, token: Record<string, unknown>): void {
  ;(tree[group] ??= {})[tokenKey(cssName)] = token
}

type Flat = Map<string, Record<string, unknown>>

function flatten(tree: Tree, into: Flat): void {
  for (const group of Object.values(tree))
    for (const [k, t] of Object.entries(group)) into.set(k, t)
}

const camel = (s: string): string => s.replace(/[-_]([a-z0-9])/g, (_, c: string) => c.toUpperCase())

/**
 * Plain-data export for React Native / Expo (`@cascivo/tokens/data`). Merges base + theme, follows
 * aliases against the merged set (so a theme that moves `radius-base` moves its aliases), then
 * keeps only what RN can use as a number or string: rem → px at 16px, oklch → sRGB hex
 * (`#rrggbbaa` when translucent). calc()/clamp()/em/var() values were never converted (see
 * `notExported`), so they are absent rather than emitted as unusable strings.
 */
function nativeData(base: Tree, themeDocs: Map<string, Tree>): string {
  const baseFlat: Flat = new Map()
  flatten(base, baseFlat)
  const px = (v: unknown): number | undefined => {
    if (!isRecord(v) || typeof v['value'] !== 'number') return undefined
    return v['unit'] === 'rem' ? v['value'] * 16 : v['value']
  }
  const hex = (v: unknown): string | undefined => {
    if (!isRecord(v) || typeof v['hex'] !== 'string') return undefined
    const a = typeof v['alpha'] === 'number' ? v['alpha'] : 1
    return a === 1
      ? v['hex']
      : `${v['hex']}${Math.round(a * 255)
          .toString(16)
          .padStart(2, '0')}`
  }
  const out: Record<string, unknown> = {}
  for (const [theme, tree] of themeDocs) {
    const flat: Flat = new Map(baseFlat)
    flatten(tree, flat)
    const resolve = (key: string): Record<string, unknown> | undefined => {
      let t = flat.get(key)
      for (let i = 0; i < 8 && t && typeof t['$value'] === 'string'; i++) {
        const m = /^\{[^.]+\.(.+)\}$/.exec(t['$value'])
        t = m?.[1] ? flat.get(m[1]) : undefined
      }
      return t
    }
    const colors: Record<string, string> = {}
    const space: Record<string, number> = {}
    const radius: Record<string, number> = {}
    const fontSizes: Record<string, number> = {}
    const lineHeights: Record<string, number> = {}
    const fontWeights: Record<string, string> = {}
    const fontFamilies: Record<string, string> = {}
    for (const key of [...flat.keys()].sort()) {
      const t = resolve(key)
      if (!t) continue
      const v = t['$value']
      const set = (prefix: string, into: Record<string, unknown>, val: unknown): void => {
        if (key.startsWith(prefix) && val !== undefined) into[camel(key.slice(prefix.length))] = val
      }
      if (t['$type'] === 'color') {
        const h = hex(v)
        if (h) colors[camel(key.replace(/^color-/, ''))] = h
      } else if (t['$type'] === 'dimension') {
        set('space-', space, px(v))
        set('radius-', radius, px(v))
        set('font-size-', fontSizes, px(v))
      } else if (t['$type'] === 'number') set('leading-', lineHeights, v)
      else if (t['$type'] === 'fontWeight') set('font-', fontWeights, String(v))
      else if (t['$type'] === 'fontFamily' && Array.isArray(v))
        set('font-', fontFamilies, v.join(', '))
    }
    const bg = (
      isRecord(resolve('color-background')?.['$value'])
        ? resolve('color-background')?.['$value']
        : undefined
    ) as { components?: number[] } | undefined
    const scheme = (bg?.components?.[0] ?? 1) < 0.5 ? 'dark' : 'light'
    out[theme] = {
      name: theme,
      scheme,
      colors,
      space,
      radius,
      typography: { fontSizes, lineHeights, fontWeights, fontFamilies },
    }
  }
  const names = Object.keys(out)
  return `// Generated by scripts/tokens/generate-dtcg.ts (pnpm regen). Do not edit.
// Plain data for React Native / Expo: numbers are px (1rem = 16px), colors are sRGB hex,
// lineHeights are unitless ratios (multiply by the font size for RN's px lineHeight).
// calc()/clamp()/em/var() tokens are omitted, never emitted as strings.

export type FontWeight = '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900'

export interface Theme {
  name: ThemeName
  scheme: 'light' | 'dark'
  /** Role -> \`#rrggbb\` (\`#rrggbbaa\` when translucent). */
  colors: Record<string, string>
  /** Step (\`4\` = \`--cascivo-space-4\`) -> px. */
  space: Record<string, number>
  /** Name (\`md\`, \`full\`) -> px. */
  radius: Record<string, number>
  typography: {
    /** \`xs\`..\`4xl\` -> px. */
    fontSizes: Record<string, number>
    /** \`tight\`, \`normal\`.. -> unitless ratio. */
    lineHeights: Record<string, number>
    fontWeights: Record<string, FontWeight>
    /** CSS font stacks (\`sans\`, \`mono\`, \`display\`); register a loaded font and pick from it in RN. */
    fontFamilies: Record<string, string>
  }
}

export type ThemeName = ${names.map((n) => `'${n}'`).join(' | ')}

export const themeNames: ThemeName[] = ${JSON.stringify(names)}

export const themes: Record<ThemeName, Theme> = ${JSON.stringify(out, null, 2)}
`
}

async function main(): Promise<void> {
  const catalog = parseCatalog(await readJson(join(ROOT, 'apps/site/public/tokens.catalog.json')))
  const variants = parseVariants(
    await readJson(join(ROOT, 'apps/site/public/tokens.variants.json')),
  )
  const groupOf = new Map(catalog.map((t) => [t.name, t.group]))

  // ── base set ──────────────────────────────────────────────────────────────
  const base: Tree = {}
  const unconverted: string[] = []
  const typeOf = new Map<string, DtcgValue['$type']>()

  // Literal tokens first, so every alias below can be typed from its target.
  for (const t of catalog) {
    if (varTarget(t.value)) continue
    const converted = convertValue(t.resolvedDefault ?? t.value, t.group)
    if (!converted) {
      unconverted.push(t.name)
      continue
    }
    typeOf.set(t.name, converted.$type)
    put(base, t.group, t.name, { ...converted, $description: `CSS: ${t.name} (${t.layer})` })
  }
  // Aliases: resolve chains until a typed literal is reached.
  let pending = catalog.filter((t) => varTarget(t.value))
  for (let pass = 0; pass < 8 && pending.length > 0; pass++) {
    pending = pending.filter((t) => {
      const target = varTarget(t.value) ?? ''
      const type = typeOf.get(target)
      const targetGroup = groupOf.get(target)
      if (!type || !targetGroup) return true
      typeOf.set(t.name, type)
      put(base, t.group, t.name, {
        $type: type,
        $value: aliasOf(targetGroup, target),
        $description: `CSS: ${t.name} (${t.layer}) = var(${target})`,
      })
      return false
    })
  }
  unconverted.push(...pending.map((t) => t.name))

  const baseDoc = {
    $description:
      'cascivo design tokens, exported from the CSS custom properties. Theme values live in themes/*.tokens.json, selected by cascivo.resolver.json.',
    ...base,
    $extensions: {
      'com.cascivo': {
        // Values DTCG cannot express (calc(), em, color-mix()) — consume these from the CSS.
        notExported: unconverted.sort(),
      },
    },
  }

  // ── per-theme sets ────────────────────────────────────────────────────────
  const themes = variants.themes.filter((t) => !NON_THEMES.has(t)).sort()
  const themeDocs = new Map<string, Tree>()
  for (const theme of themes) {
    const tree: Tree = {}
    for (const v of variants.tokens) {
      const raw = v.byTheme[theme]
      const group = groupOf.get(v.name) ?? v.group
      const converted = raw === undefined ? undefined : convertValue(raw, group)
      if (converted) put(tree, group, v.name, converted)
    }
    themeDocs.set(theme, tree)
  }

  const resolver = {
    $schema: 'https://www.designtokens.org/schemas/2025.10/resolver.json',
    version: '2025.10',
    name: 'cascivo',
    description: `Base tokens, then one of the ${themes.length} first-party themes.`,
    sets: { base: { sources: [{ $ref: 'cascivo.tokens.json' }] } },
    modifiers: {
      theme: {
        description: 'First-party theme — the value of the data-theme attribute.',
        contexts: Object.fromEntries(themes.map((t) => [t, [{ $ref: `themes/${t}.tokens.json` }]])),
        default: 'light',
      },
    },
    resolutionOrder: [{ $ref: '#/sets/base' }, { $ref: '#/modifiers/theme' }],
  }

  await writeFile(join(ROOT, 'packages/tokens/src/data.ts'), nativeData(base, themeDocs))

  const json = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`
  for (const dir of OUT_DIRS) {
    await rm(dir, { recursive: true, force: true })
    await mkdir(join(dir, 'themes'), { recursive: true })
    await writeFile(join(dir, 'cascivo.tokens.json'), json(baseDoc))
    await writeFile(join(dir, 'cascivo.resolver.json'), json(resolver))
    for (const [theme, tree] of themeDocs) {
      await writeFile(join(dir, 'themes', `${theme}.tokens.json`), json(tree))
    }
  }
  console.log(
    `dtcg: ${typeOf.size} tokens exported, ${unconverted.length} left to CSS, ${themes.length} themes`,
  )
}

await main()
