// One component's full registry entry, fetched per page from /docs-data/components/<name>.json
// (written by the docs-data plugin in vite.config.ts) instead of bundling all of registry.json.
// The body is a network payload, so it is bound as `unknown` and rebuilt field by field: a
// truncated deploy or a stale cache must give the not-found state, never a page that throws.
// Import-free apart from types and the category list, so vite.config.ts can use the same checks.
import { CATEGORY_ORDER, type Category } from './category-head'
import type {
  Anatomy,
  ClientJs,
  ComponentMeta,
  ContractTier,
  EntryType,
  Intent,
  IntentAntiPattern,
  IntentRelated,
  PropMeta,
  RegistryEntry,
} from './registry-types'

const ENTRY_TYPES: readonly EntryType[] = [
  'component',
  'layout',
  'block',
  'chart',
  'section',
  'flow',
  'editor',
]

/**
 * Registry slugs: kebab-case segments, optionally category-prefixed (`chart/area-chart`). The
 * name becomes a file path at build time and a URL at runtime, so nothing else gets through.
 */
const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/

export function isSafeComponentName(name: string): boolean {
  return NAME_RE.test(name)
}

/** Where a component's entry is served; each segment encoded, the `/` between them kept. */
export function componentDataUrl(name: string): string {
  return `/docs-data/components/${name.split('/').map(encodeURIComponent).join('/')}.json`
}

type Rec = Record<string, unknown>

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/** A string array, or null if it is not one (one bad element rejects the whole array). */
function strings(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  const out: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') return null
    out.push(item)
  }
  return out
}

/** Every element parsed by `parse`, or null if any of them fails. */
function list<T>(value: unknown, parse: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) return null
  const out: T[] = []
  for (const item of value) {
    const parsed = parse(item)
    if (parsed === null) return null
    out.push(parsed)
  }
  return out
}

function category(value: unknown): Category | null {
  return CATEGORY_ORDER.find((c) => c === value) ?? null
}

function entryType(value: unknown): EntryType | null {
  return ENTRY_TYPES.find((t) => t === value) ?? null
}

function parseProp(value: unknown): PropMeta | null {
  if (!isRecord(value)) return null
  const name = str(value['name'])
  const type = str(value['type'])
  const required = value['required']
  if (name === null || type === null || typeof required !== 'boolean') return null
  const prop: PropMeta = { name, type, required }
  const def = value['default']
  if (def !== undefined) {
    if (typeof def !== 'string') return null
    prop.default = def
  }
  const description = value['description']
  if (description !== undefined) {
    if (typeof description !== 'string') return null
    prop.description = description
  }
  const visibility = value['nameVisibility']
  if (visibility !== undefined) {
    if (visibility !== 'visible' && visibility !== 'invisible') return null
    prop.nameVisibility = visibility
  }
  return prop
}

function parseExample(value: unknown): ComponentMeta['examples'][number] | null {
  if (!isRecord(value)) return null
  const title = str(value['title'])
  const code = str(value['code'])
  if (title === null || code === null) return null
  const description = value['description']
  if (description === undefined) return { title, code }
  return typeof description === 'string' ? { title, code, description } : null
}

function parseAntiPattern(value: unknown): IntentAntiPattern | null {
  if (!isRecord(value)) return null
  const bad = str(value['bad'])
  const why = str(value['why'])
  if (bad === null || why === null) return null
  const good = value['good']
  if (good === undefined) return { bad, why }
  return typeof good === 'string' ? { bad, good, why } : null
}

function parseRelated(value: unknown): IntentRelated | null {
  if (!isRecord(value)) return null
  const name = str(value['name'])
  const relationship = str(value['relationship'])
  const reason = str(value['reason'])
  if (name === null || relationship === null || reason === null) return null
  return { name, relationship, reason }
}

function bool(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

/** `undefined` when absent, null when present but malformed. */
function optional<T>(value: unknown, parse: (v: unknown) => T | null): T | undefined | null {
  return value === undefined ? undefined : parse(value)
}

function parseIntent(value: unknown): Intent | null {
  if (!isRecord(value)) return null
  const whenToUse = optional(value['whenToUse'], strings)
  const whenNotToUse = optional(value['whenNotToUse'], strings)
  const antiPatterns = optional(value['antiPatterns'], (v) => list(v, parseAntiPattern))
  const related = optional(value['related'], (v) => list(v, parseRelated))
  const a11yRationale = optional(value['a11yRationale'], str)
  if (
    whenToUse === null ||
    whenNotToUse === null ||
    antiPatterns === null ||
    related === null ||
    a11yRationale === null
  ) {
    return null
  }
  const intent: Intent = {}
  if (whenToUse) intent.whenToUse = whenToUse
  if (whenNotToUse) intent.whenNotToUse = whenNotToUse
  if (antiPatterns) intent.antiPatterns = antiPatterns
  if (related) intent.related = related
  if (a11yRationale !== undefined) intent.a11yRationale = a11yRationale
  return intent
}

function parseClientJs(value: unknown): ClientJs | null {
  return value === 'none' || value === 'enhancement' || value === 'required' ? value : null
}

function parseTier(value: unknown): ContractTier | null {
  return value === 'static' || value === 'native' || value === 'behaviour' ? value : null
}

/** `element` is one tag name or a list of alternatives. */
function elementNames(value: unknown): string[] | null {
  if (typeof value === 'string') return [value]
  return strings(value)
}

function parseAnatomy(value: unknown): Anatomy | null {
  if (!isRecord(value) || !isRecord(value['root'])) return null
  const root = elementNames(value['root']['element'])
  if (root === null) return null
  const parts: Anatomy['parts'] = []
  const rawParts = value['parts']
  if (rawParts !== undefined) {
    if (!isRecord(rawParts)) return null
    for (const [name, part] of Object.entries(rawParts)) {
      if (!isRecord(part)) return null
      const elements = elementNames(part['element'])
      if (elements === null) return null
      parts.push({ name, elements })
    }
  }
  return { root, parts }
}

function parseAccessibility(value: unknown): ComponentMeta['accessibility'] | null {
  if (!isRecord(value)) return null
  const role = str(value['role'])
  const wcag = str(value['wcag'])
  const keyboard = strings(value['keyboard'])
  if (role === null || wcag === null || keyboard === null) return null
  const apgPattern = optional(value['apgPattern'], str)
  const reducedMotion = optional(value['reducedMotion'], bool)
  const forcedColors = optional(value['forcedColors'], bool)
  if (apgPattern === null || reducedMotion === null || forcedColors === null) return null
  const accessibility: ComponentMeta['accessibility'] = { role, wcag, keyboard }
  if (apgPattern !== undefined) accessibility.apgPattern = apgPattern
  if (reducedMotion !== undefined) accessibility.reducedMotion = reducedMotion
  if (forcedColors !== undefined) accessibility.forcedColors = forcedColors
  return accessibility
}

function parseMeta(value: unknown): ComponentMeta | null {
  if (!isRecord(value)) return null
  const name = str(value['name'])
  const description = str(value['description'])
  const cat = category(value['category'])
  const states = strings(value['states'])
  const variants = strings(value['variants'])
  const sizes = strings(value['sizes'])
  const props = list(value['props'], parseProp)
  const tokens = strings(value['tokens'])
  const accessibility = parseAccessibility(value['accessibility'])
  const examples = list(value['examples'], parseExample)
  const dependencies = strings(value['dependencies'])
  const tags = strings(value['tags'])
  const intent = optional(value['intent'], parseIntent)
  const clientJs = optional(value['clientJs'], parseClientJs)
  const contractTier = optional(value['contractTier'], parseTier)
  const anatomy = optional(value['anatomy'], parseAnatomy)
  if (
    name === null ||
    description === null ||
    cat === null ||
    states === null ||
    variants === null ||
    sizes === null ||
    props === null ||
    tokens === null ||
    accessibility === null ||
    examples === null ||
    dependencies === null ||
    tags === null ||
    intent === null ||
    clientJs === null ||
    contractTier === null ||
    anatomy === null
  ) {
    return null
  }
  const meta: ComponentMeta = {
    name,
    description,
    category: cat,
    states,
    variants,
    sizes,
    props,
    tokens,
    accessibility,
    examples,
    dependencies,
    tags,
  }
  if (intent) meta.intent = intent
  if (clientJs) meta.clientJs = clientJs
  if (contractTier) meta.contractTier = contractTier
  if (anatomy) meta.anatomy = anatomy
  return meta
}

/**
 * Narrow an untrusted registry entry (a fetched `/docs-data/components/<name>.json` body, or a
 * registry.json element at build time) to the fields the docs render. Unknown fields are
 * dropped; a missing or ill-typed rendered field rejects the whole entry.
 */
export function parseRegistryEntry(value: unknown): RegistryEntry | null {
  if (!isRecord(value)) return null
  const name = str(value['name'])
  const description = str(value['description'])
  const cat = category(value['category'])
  const version = str(value['version'])
  const files = strings(value['files'])
  const dependencies = strings(value['dependencies'])
  const tags = strings(value['tags'])
  const type = optional(value['type'], entryType)
  const meta = parseMeta(value['meta'])
  if (
    name === null ||
    !isSafeComponentName(name) ||
    description === null ||
    cat === null ||
    version === null ||
    files === null ||
    dependencies === null ||
    tags === null ||
    type === null ||
    meta === null
  ) {
    return null
  }
  const entry: RegistryEntry = {
    name,
    description,
    category: cat,
    version,
    files,
    dependencies,
    tags,
    meta,
  }
  if (type) entry.type = type
  return entry
}

/** The slice of `fetch` the loader uses, so tests can drive it without a network. */
export type FetchLike = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>

export interface ComponentLoader {
  /** The entry, or null when it does not exist or its payload is invalid. Rejects on a network error. */
  load(name: string): Promise<RegistryEntry | null>
  /** A settled result, without fetching: `undefined` when not loaded yet. */
  peek(name: string): RegistryEntry | null | undefined
}

export function createComponentLoader(fetchImpl: FetchLike): ComponentLoader {
  const settled = new Map<string, RegistryEntry | null>()
  const pending = new Map<string, Promise<RegistryEntry | null>>()

  return {
    peek: (name) => settled.get(name),
    load(name) {
      if (settled.has(name)) return Promise.resolve(settled.get(name) ?? null)
      const inFlight = pending.get(name)
      if (inFlight) return inFlight
      if (!isSafeComponentName(name)) return Promise.resolve(null)
      const request = fetchImpl(componentDataUrl(name))
        .then((res) =>
          // A body that is not JSON (an HTML fallback page) is a missing entry, not an outage.
          res.ok ? res.json().then(parseRegistryEntry, () => null) : null,
        )
        .then(
          (entry) => {
            settled.set(name, entry)
            pending.delete(name)
            return entry
          },
          (error: unknown) => {
            // Not cached: a flaky network should be retried on the next visit.
            pending.delete(name)
            throw error
          },
        )
      pending.set(name, request)
      return request
    },
  }
}

/** The page-wide loader: one fetch per component per session. */
export const componentLoader: ComponentLoader = createComponentLoader((url) => fetch(url))
