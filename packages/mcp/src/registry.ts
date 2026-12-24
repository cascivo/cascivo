import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { CASCIVO_HOST } from './host.js'
import { intentNames, queryWords } from './intent.js'
import { parsePayload } from './payload.js'

export interface PropManifest {
  name: string
  type: string
  required: boolean
  default?: string
  description?: string
}

export interface ComponentManifest {
  name: string
  description: string
  category: string
  /**
   * Present when the component is deprecated. Agents must surface this before recommending
   * the component — the whole point is that it is visible at discovery time rather than after
   * the source is already vendored.
   */
  deprecated?: { since: string; replacement: string; note?: string }
  states: string[]
  variants: string[]
  sizes: string[]
  props: PropManifest[]
  tokens: string[]
  accessibility: { role: string; wcag: string; keyboard: string[] }
  examples: { title: string; code: string; description?: string }[]
  dependencies: string[]
  tags: string[]
}

export interface RegistryComponent {
  name: string
  type?: 'component' | 'layout' | 'block' | 'chart' | 'section' | 'flow' | 'editor'
  description: string
  category: string
  version: string
  files: string[]
  /** filename → sha256 of upstream content — lets agents detect drift between installed and current source. */
  fileHashes?: Record<string, string>
  /** Present when the component is deprecated — surfaced by `list_components`/`get_component`. */
  deprecated?: { since: string; replacement: string; note?: string }
  /**
   * Foreign names for this component in peer systems — `toggle` carries `Switch`, `modal`
   * carries `Dialog`. `getComponent` and `searchComponents` resolve through these, so an
   * agent that asks for the name it knows is answered instead of told it does not exist.
   */
  aliases?: string[]
  dependencies: string[]
  tags: string[]
  meta: ComponentManifest
}

export interface Registry {
  version: string
  generatedAt: string
  components: RegistryComponent[]
}

const deprecatedSchema = z.looseObject({
  since: z.string(),
  replacement: z.string(),
  note: z.string().optional(),
})

const registrySchema = z.looseObject({
  version: z.string(),
  generatedAt: z.string(),
  components: z.array(
    z.looseObject({
      name: z.string(),
      type: z
        .enum(['component', 'layout', 'block', 'chart', 'section', 'flow', 'editor'])
        .optional(),
      description: z.string(),
      category: z.string(),
      version: z.string(),
      files: z.array(z.string()),
      fileHashes: z.record(z.string(), z.string()).optional(),
      deprecated: deprecatedSchema.optional(),
      aliases: z.array(z.string()).optional(),
      dependencies: z.array(z.string()),
      tags: z.array(z.string()),
      meta: z.looseObject({
        name: z.string(),
        description: z.string(),
        category: z.string(),
        deprecated: deprecatedSchema.optional(),
        states: z.array(z.string()),
        variants: z.array(z.string()),
        sizes: z.array(z.string()),
        props: z.array(
          z.looseObject({
            name: z.string(),
            type: z.string(),
            required: z.boolean(),
            default: z.string().optional(),
            description: z.string().optional(),
          }),
        ),
        tokens: z.array(z.string()),
        accessibility: z.looseObject({
          role: z.string(),
          wcag: z.string(),
          keyboard: z.array(z.string()),
        }),
        examples: z.array(
          z.looseObject({
            title: z.string(),
            code: z.string(),
            description: z.string().optional(),
          }),
        ),
        dependencies: z.array(z.string()),
        tags: z.array(z.string()),
      }),
    }),
  ),
})

const registryDirectorySchema = z.array(
  z.looseObject({
    namespace: z.string().min(1),
    name: z.string().min(1),
    description: z.string().optional(),
    registryUrl: z.string().min(1),
    verified: z.boolean().optional(),
    homepage: z.string().optional(),
  }),
)

export function parseRegistry(raw: unknown): Registry {
  return parsePayload<Registry>(registrySchema, raw, 'registry')
}

export function parseRegistryDirectory(raw: unknown): RegistryDirectoryEntry[] {
  return parsePayload<RegistryDirectoryEntry[]>(registryDirectorySchema, raw, 'registry directory')
}

const HERE = dirname(fileURLToPath(import.meta.url))

/**
 * Resolve the registry.json location. Checks, in order: an explicit path, the
 * `CASCIVO_REGISTRY_PATH` env var, a copy bundled next to the built server
 * (published package), and the monorepo root (dev).
 */
export function resolveRegistryPath(explicit?: string): string {
  const candidates = [
    explicit,
    process.env.CASCIVO_REGISTRY_PATH,
    join(HERE, 'registry.json'),
    join(HERE, '..', '..', '..', 'registry.json'),
    join(HERE, '..', '..', 'registry.json'),
  ].filter((p): p is string => typeof p === 'string' && p.length > 0)

  return (
    candidates.find((p) => existsSync(p)) ?? candidates[candidates.length - 1] ?? 'registry.json'
  )
}

export function loadRegistry(path?: string): Registry {
  const resolved = resolveRegistryPath(path)
  try {
    return parseRegistry(JSON.parse(readFileSync(resolved, 'utf8')) as unknown)
  } catch (error) {
    throw new Error(
      `Invalid registry at ${resolved}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

/** List component manifests, optionally filtered by category and/or type. */
export function listComponents(
  registry: Registry,
  category?: string,
  type?: string,
): ComponentManifest[] {
  let entries = registry.components
  if (category) entries = entries.filter((c) => c.category === category)
  if (type) entries = entries.filter((c) => c.type === type)
  return entries.map((c) => c.meta)
}

/** Registry-name, display-name, or foreign-name match. See `RegistryComponent.aliases`. */
function matchesName(c: RegistryComponent, target: string): boolean {
  return (
    c.name.toLowerCase() === target ||
    c.meta.name.toLowerCase() === target ||
    (c.aliases ?? []).some((a) => a.toLowerCase() === target)
  )
}

/** `charts/line-chart`, `LineChart`, `line_chart` → `linechart`: the spelling-free form of a name. */
function nameKey(name: string): string {
  const last = name.trim().split('/').pop() ?? ''
  return last.toLowerCase().replace(/[^a-z0-9]/g, '')
}

// When a loose spelling matches entries of several types (`calendar` is a component and the last
// segment of `chart/calendar`), the one an agent most likely means wins.
const RESOLVE_RANK: Record<string, number> = { component: 0, layout: 1, chart: 2, block: 3 }

/**
 * The one name resolver every tool uses, so `get_context "data-table"` and `get_component
 * "line-chart"` answer the same entry. An exact registry, display or alias name wins (in registry
 * order); otherwise the name is compared spelling-free on its last path segment, so kebab-case,
 * PascalCase, snake_case and `charts/line-chart` all resolve.
 */
export function resolveName(registry: Registry, name: string): RegistryComponent | undefined {
  const target = name.trim().toLowerCase()
  if (target === '') return undefined
  const exact = registry.components.find((c) => matchesName(c, target))
  if (exact) return exact
  const key = nameKey(target)
  if (key === '') return undefined
  const loose = registry.components.filter((c) =>
    [c.name, c.meta.name, ...(c.aliases ?? [])].some((n) => nameKey(n) === key),
  )
  return loose.sort(
    (a, b) =>
      (RESOLVE_RANK[a.type ?? 'component'] ?? 9) - (RESOLVE_RANK[b.type ?? 'component'] ?? 9),
  )[0]
}

/** Find one component manifest by any spelling `resolveName` accepts. */
export function getComponent(registry: Registry, name: string): ComponentManifest | undefined {
  return resolveName(registry, name)?.meta
}

/**
 * Manifest enriched with distribution facts (version, file hashes) so an agent
 * can compare its installed copy against upstream — `getComponent` alone
 * drops those registry-entry fields.
 */
export function getComponentWithVersion(
  registry: Registry,
  name: string,
):
  | (ComponentManifest & { version: string; files: string[]; fileHashes?: Record<string, string> })
  | undefined {
  const entry = resolveName(registry, name)
  if (!entry) return undefined
  return {
    ...entry.meta,
    version: entry.version,
    files: entry.files,
    ...(entry.fileHashes ? { fileHashes: entry.fileHashes } : {}),
  }
}

/**
 * The part of a manifest needed to write a correct usage: props (with their descriptions, which
 * carry the non-obvious rules such as a numeric `gap`), one example and the a11y contract.
 * Tokens, states, tags and the rest of the examples are what make a full manifest large.
 */
export function compactManifest(meta: ComponentManifest): {
  name: string
  description: string
  deprecated?: ComponentManifest['deprecated']
  props: PropManifest[]
  example?: string
  accessibility: ComponentManifest['accessibility']
} {
  const example = meta.examples[0]?.code
  return {
    name: meta.name,
    description: meta.description,
    ...(meta.deprecated ? { deprecated: meta.deprecated } : {}),
    props: meta.props,
    ...(example ? { example } : {}),
    accessibility: meta.accessibility,
  }
}

// ---------------------------------------------------------------------------
// Multi-registry support
// ---------------------------------------------------------------------------

export interface RegistryDirectoryEntry {
  namespace: string
  name: string
  description?: string
  registryUrl: string
  verified?: boolean
  homepage?: string
}

const DIRECTORY_URL = `${CASCIVO_HOST}/r/registries.json`
const FETCH_TIMEOUT_MS = 15_000
const MAX_BODY_BYTES = 1_048_576 // 1 MB

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

async function fetchWithGuards(url: string, fetchFn: FetchFn = fetch): Promise<string | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetchFn(url, { signal: controller.signal })
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    if (buf.byteLength > MAX_BODY_BYTES) return null
    return new TextDecoder().decode(buf)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Fetch the central cascivo registry directory. Returns empty array on failure. */
export async function fetchDirectory(fetchFn?: FetchFn): Promise<RegistryDirectoryEntry[]> {
  const raw = await fetchWithGuards(DIRECTORY_URL, fetchFn)
  if (!raw) return []
  try {
    return parseRegistryDirectory(JSON.parse(raw) as unknown)
  } catch {
    return []
  }
}

/** Fetch the component index from a namespace's registryUrl. Returns null on failure. */
export async function fetchRegistryIndex(
  registryUrl: string,
  fetchFn?: FetchFn,
): Promise<Registry | null> {
  // Resolve the registry.json URL: replace trailing `{name}` template or append /registry.json
  const indexUrl = registryUrl.includes('{name}')
    ? registryUrl.replace('{name}', 'registry').replace(/\/registry$/, '/registry.json')
    : registryUrl.replace(/\/?$/, '/registry.json').replace(/\/\/registry\.json$/, '/registry.json')
  const raw = await fetchWithGuards(indexUrl, fetchFn)
  if (!raw) return null
  try {
    return parseRegistry(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

/**
 * Parse the `CASCIVO_REGISTRIES` env var (falling back to the pre-rename `CASCADE_REGISTRIES`,
 * so existing configs keep working) — returns empty array on failure.
 */
export function getEnvRegistries(): RegistryDirectoryEntry[] {
  const raw = process.env['CASCIVO_REGISTRIES'] || process.env['CASCADE_REGISTRIES']
  if (!raw) return []
  try {
    return parseRegistryDirectory(JSON.parse(raw) as unknown)
  } catch {
    return []
  }
}

/** Merge directory entries with env entries (env wins on namespace collision). */
export function mergeRegistries(
  directory: RegistryDirectoryEntry[],
  env: RegistryDirectoryEntry[],
): RegistryDirectoryEntry[] {
  const map = new Map<string, RegistryDirectoryEntry>()
  for (const entry of directory) map.set(entry.namespace, entry)
  for (const entry of env) map.set(entry.namespace, entry)
  return Array.from(map.values())
}

/** Fuzzy search over name, tags, and description. */
export function searchComponents(registry: Registry, query: string): ComponentManifest[] {
  const q = query.toLowerCase().trim()
  if (q === '') return []
  return registry.components
    .filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q)) ||
        // A foreign name is an exact-match concept, not a substring one: `Switch` must find
        // `toggle`, but a search for "s" must not rank every aliased component first.
        (c.aliases ?? []).some((a) => a.toLowerCase() === q),
    )
    .map((c) => c.meta)
}

// ---------------------------------------------------------------------------
// Agent-sized discovery rows
// ---------------------------------------------------------------------------

/**
 * One line of discovery: enough to pick a component, small enough that the whole registry fits
 * an agent's context (full manifests for every entry were ~1.2MB). `get_component` has the rest.
 */
export interface ComponentSummary {
  name: string
  category: string
  type: NonNullable<RegistryComponent['type']>
  description: string
  aliases?: string[]
}

export function summarizeComponent(c: RegistryComponent): ComponentSummary {
  return {
    name: c.meta.name,
    category: c.category,
    type: c.type ?? 'component',
    description: c.description,
    ...(c.aliases && c.aliases.length > 0 ? { aliases: c.aliases } : {}),
  }
}

/** The categories the registry actually uses, so a tool schema cannot drift from the data. */
export function registryCategories(registry: Registry): string[] {
  return [...new Set(registry.components.map((c) => c.category))].sort()
}

/** The entry types the registry actually uses (`component` when untyped), so the schema cannot drift. */
export function registryTypes(registry: Registry): string[] {
  return [...new Set(registry.components.map((c) => c.type ?? 'component'))].sort()
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Split `DateRangePicker` / `date-range-picker` into words so "date" matches at a boundary. */
function nameWords(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .toLowerCase()
}

/**
 * Relevance of one entry to a query: name > alias > tag > description, each tier only on a
 * word-boundary match so "date" does not rank "update" or "validated" text. Zero means no match.
 */
function relevance(c: RegistryComponent, q: string): number {
  const word = new RegExp(`\\b${escapeRegExp(q)}`)
  const names = [c.name.toLowerCase(), c.meta.name.toLowerCase()]
  const aliases = (c.aliases ?? []).map((a) => a.toLowerCase())
  if (names.includes(q)) return 100
  if (aliases.includes(q)) return 90
  if (names.some((n) => n.startsWith(q))) return 80
  if (word.test(nameWords(c.meta.name))) return 70
  if (aliases.some((a) => word.test(nameWords(a)))) return 60
  if (c.tags.some((t) => t.toLowerCase() === q)) return 50
  if (c.tags.some((t) => word.test(t.toLowerCase()))) return 40
  if (word.test(c.description.toLowerCase())) return 20
  return 0
}

// An intent phrase ("autocomplete", "choose one") names its component outright, so it outranks
// every single-word match, but never a whole-phrase match.
const INTENT_SCORE = 150

/**
 * Ranked search (best first, then by name) over name, aliases, tags and description. The whole
 * phrase is scored first and always wins ("date picker" ranks DatePicker above anything that
 * merely mentions "date"); below it, each non-stopword token scores on its own and the scores add
 * up, so a multi-word intent ("form validation", "table pagination") still finds something.
 * `searchComponents` keeps its unranked substring contract for existing callers.
 */
export function rankComponents(registry: Registry, query: string): RegistryComponent[] {
  const q = query.toLowerCase().trim()
  if (q === '') return []
  const words = queryWords(q)
  const intended = intentNames(q)
  return registry.components
    .map((c) => {
      const phrase = relevance(c, q)
      const perToken = words.reduce((sum, w) => sum + relevance(c, w), 0)
      const intent = intended.has(c.meta.name) ? INTENT_SCORE : 0
      return { c, phrase, rest: perToken + intent }
    })
    .filter((r) => r.phrase > 0 || r.rest > 0)
    .sort(
      (a, b) =>
        b.phrase - a.phrase || b.rest - a.rest || a.c.meta.name.localeCompare(b.c.meta.name),
    )
    .map((r) => r.c)
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min((prev[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost)
    }
    prev = row
  }
  return prev[b.length] ?? 0
}

/** Up to `limit` display names within edit distance 3 of `name` (closest first). */
export function suggestComponentNames(registry: Registry, name: string, limit = 3): string[] {
  const target = nameKey(name)
  if (target === '') return []
  const best = new Map<string, number>()
  for (const c of registry.components) {
    const candidates = [c.name, c.meta.name, ...(c.aliases ?? [])].map(nameKey)
    const d = Math.min(...candidates.map((n) => levenshtein(target, n)))
    if (d <= 3 && d < (best.get(c.meta.name) ?? Infinity)) best.set(c.meta.name, d)
  }
  return [...best]
    .map(([n, d]) => ({ name: n, d }))
    .sort((a, b) => a.d - b.d || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((s) => s.name)
}

/**
 * The one not-found message for a component, block or chart name: a few close matches, never the
 * whole registry (a miss in `get_context` once listed all 218 names).
 */
export function notFoundMessage(registry: Registry, name: string, where = ''): string {
  const suggestions = suggestComponentNames(registry, name)
  const hint =
    suggestions.length > 0
      ? ` Did you mean: ${suggestions.join(', ')}?`
      : ' Use search_components to find it.'
  return `Component "${name}" not found${where}.${hint}`
}
