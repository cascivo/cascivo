import { fetchCached, fetchJsonFresh } from './http.js'

export interface RegistryComponent {
  name: string
  type?: 'component' | 'layout' | 'block' | 'chart' | 'section' | 'flow' | 'editor'
  description: string
  category: string
  version: string
  files: string[]
  /** filename → sha256 of upstream content — used by `update --check`. */
  fileHashes?: Record<string, string>
  /** npm package to install (charts/flow/editor). */
  install?: string
  /** stylesheet the npm package requires, e.g. `@cascivo/charts/styles.css`. */
  styles?: string
  /** Present when the component is deprecated — rendered by `list`, `search` and `add`. */
  deprecated?: { since: string; replacement: string; note?: string }
  /**
   * Foreign names for this component in peer systems — `toggle` carries `Switch`, `modal`
   * carries `Dialog`. `cascivo add switch` resolves through these and prints the mapping, so
   * the answer to a name every other system uses is the component rather than "not found".
   */
  aliases?: string[]
  dependencies: string[]
  /**
   * Minimum published version required for each `@cascivo/*` dependency, e.g.
   * `{ "@cascivo/i18n": ">=0.2.1" }`. Used by `add`/`doctor --drift` to detect
   * an installed peer package that is older than what this copied source needs.
   */
  peerVersions?: Record<string, string>
  /** Other registry components to install transitively (shared hooks/siblings). */
  registryDependencies?: string[]
  tags: string[]
  meta: { name: string }
}

export interface BlockRegistryEntry {
  name: string
  type: 'block'
  displayName: string
  description: string
  category: string
  version: string
  files: string[]
  dependencies: string[]
  tags: string[]
  screenshot: { light: string; dark: string }
}

export interface Registry {
  version: string
  generatedAt: string
  components: RegistryComponent[]
  blocks?: BlockRegistryEntry[]
  /** Names of first-party templates — installed via the per-item path (r/<name>.json). */
  templates: string[]
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

/** Validate and normalize raw JSON into a typed Registry. Throws on bad shape. */
export function parseRegistry(raw: unknown): Registry {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Invalid registry: expected an object')
  }
  const obj = raw as Record<string, unknown>
  if (!Array.isArray(obj.components)) {
    throw new Error('Invalid registry: "components" must be an array')
  }

  const components: RegistryComponent[] = obj.components.map((entry, i) => {
    if (typeof entry !== 'object' || entry === null) {
      throw new Error(`Invalid registry: component at index ${i} is not an object`)
    }
    const c = entry as Record<string, unknown>
    if (typeof c.name !== 'string') {
      throw new Error(`Invalid registry: component at index ${i} is missing "name"`)
    }
    const rawType = c.type
    const KNOWN_TYPES = [
      'component',
      'layout',
      'block',
      'chart',
      'section',
      'flow',
      'editor',
    ] as const
    const type = (KNOWN_TYPES as readonly string[]).includes(rawType as string)
      ? (rawType as RegistryComponent['type'])
      : undefined
    const rawMeta = c.meta
    const metaName =
      typeof rawMeta === 'object' &&
      rawMeta !== null &&
      typeof (rawMeta as Record<string, unknown>).name === 'string'
        ? ((rawMeta as Record<string, unknown>).name as string)
        : c.name
    const result: RegistryComponent = {
      name: c.name,
      description: typeof c.description === 'string' ? c.description : '',
      category: typeof c.category === 'string' ? c.category : '',
      version: typeof c.version === 'string' ? c.version : '0.0.0',
      files: asStringArray(c.files),
      dependencies: asStringArray(c.dependencies),
      tags: asStringArray(c.tags),
      meta: { name: metaName },
    }
    if (type !== undefined) result.type = type
    if (typeof c.install === 'string') result.install = c.install
    if (Array.isArray(c.aliases)) {
      const names = asStringArray(c.aliases)
      if (names.length > 0) result.aliases = names
    }
    if (typeof c.styles === 'string') result.styles = c.styles
    if (Array.isArray(c.registryDependencies)) {
      const deps = asStringArray(c.registryDependencies)
      if (deps.length > 0) result.registryDependencies = deps
    }
    if (typeof c.fileHashes === 'object' && c.fileHashes !== null) {
      const hashes: Record<string, string> = {}
      for (const [file, hash] of Object.entries(c.fileHashes as Record<string, unknown>)) {
        if (typeof hash === 'string') hashes[file] = hash
      }
      if (Object.keys(hashes).length > 0) result.fileHashes = hashes
    }
    if (typeof c.peerVersions === 'object' && c.peerVersions !== null) {
      const floors: Record<string, string> = {}
      for (const [dep, floor] of Object.entries(c.peerVersions as Record<string, unknown>)) {
        if (typeof floor === 'string') floors[dep] = floor
      }
      if (Object.keys(floors).length > 0) result.peerVersions = floors
    }
    return result
  })

  const blocks: BlockRegistryEntry[] = Array.isArray(obj.blocks)
    ? obj.blocks.flatMap((entry) => {
        if (typeof entry !== 'object' || entry === null) return []
        const b = entry as Record<string, unknown>
        if (typeof b.name !== 'string') return []
        const rawScreenshot =
          typeof b.screenshot === 'object' && b.screenshot !== null
            ? (b.screenshot as Record<string, unknown>)
            : {}
        return [
          {
            name: b.name,
            type: 'block' as const,
            displayName: typeof b.displayName === 'string' ? b.displayName : b.name,
            description: typeof b.description === 'string' ? b.description : '',
            category: typeof b.category === 'string' ? b.category : '',
            version: typeof b.version === 'string' ? b.version : '0.0.0',
            files: asStringArray(b.files),
            dependencies: asStringArray(b.dependencies),
            tags: asStringArray(b.tags),
            screenshot: {
              light: typeof rawScreenshot.light === 'string' ? rawScreenshot.light : '',
              dark: typeof rawScreenshot.dark === 'string' ? rawScreenshot.dark : '',
            },
          },
        ]
      })
    : []

  const templates: string[] = Array.isArray(obj.templates)
    ? obj.templates.flatMap((entry) => {
        if (typeof entry !== 'object' || entry === null) return []
        const name = (entry as Record<string, unknown>).name
        return typeof name === 'string' ? [name] : []
      })
    : []

  return {
    version: typeof obj.version === 'string' ? obj.version : '0.0.0',
    generatedAt: typeof obj.generatedAt === 'string' ? obj.generatedAt : '',
    components,
    blocks,
    templates,
  }
}

/**
 * Fetch and parse the registry from a URL. Retries transient failures and
 * falls back to the last cached copy when offline (via fetchJsonFresh).
 *
 * `cache: true` is for read-only commands (`list`, `search`): a copy younger
 * than the TTL is served from disk, an older one is revalidated by ETag. Every
 * command that writes files leaves it off and reads the network first.
 */
export async function fetchRegistry(
  url: string,
  opts: { cache?: boolean } = {},
): Promise<Registry> {
  try {
    if (opts.cache) return await fetchCached(url, parseRegistry)
    return parseRegistry(await fetchJsonFresh(url))
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    throw new Error(`Failed to fetch registry from ${url}: ${msg}`)
  }
}

/**
 * Find a component by name (case-insensitive, full name or unambiguous suffix).
 *
 * Examples:
 *   "layout/app-shell" → exact match on full name
 *   "app-shell"        → suffix match if exactly one entry ends with "/app-shell"
 *   "button"           → exact match (no slash, no suffix ambiguity)
 */
export function findComponent(registry: Registry, name: string): RegistryComponent | undefined {
  const target = name.toLowerCase()

  // Handle block/ prefix: look up in the blocks array.
  if (target.startsWith('block/')) {
    const blockName = target.slice('block/'.length)
    const block = (registry.blocks ?? []).find((b) => b.name.toLowerCase() === blockName)
    if (!block) throw new Error(`Block "${blockName}" not found in registry.`)
    return block as unknown as RegistryComponent
  }

  // 1. Exact full-name match (case-insensitive).
  const exact = registry.components.find((c) => c.name.toLowerCase() === target)
  if (exact) return exact

  // 2. Suffix match: resolve "app-shell" to "layout/app-shell" when unambiguous.
  const suffix = `/${target}`
  const matches = registry.components.filter((c) => c.name.toLowerCase().endsWith(suffix))
  if (matches.length === 1) return matches[0]

  // 3. Foreign name: `switch` → `toggle`, `dialog` → `modal`. Last, so a real component name
  // always wins over somebody else's word for a different component.
  return registry.components.find((c) => (c.aliases ?? []).some((a) => a.toLowerCase() === target))
}

/**
 * The foreign name `input` resolved through, when it was not the component's own name — so a
 * caller can say "Switch → toggle" rather than silently installing something else.
 */
export function resolvedAlias(entry: RegistryComponent, requested: string): string | undefined {
  const target = requested.toLowerCase()
  if (entry.name.toLowerCase() === target || entry.name.toLowerCase().endsWith(`/${target}`)) {
    return undefined
  }
  return (entry.aliases ?? []).find((a) => a.toLowerCase() === target)
}

/** Fuzzy-ish search over name, tags and description. */
export function searchComponents(registry: Registry, query: string): RegistryComponent[] {
  const q = query.toLowerCase()
  return registry.components.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.tags.some((t) => t.toLowerCase().includes(q)) ||
      // Exact match only: a foreign name is a whole concept, not a substring to rank on.
      (c.aliases ?? []).some((a) => a.toLowerCase() === q),
  )
}

/** Extract the file name from a registry file URL. */
export function fileName(url: string): string {
  const stripped = url.split(/[?#]/)[0] ?? url
  return stripped.split('/').pop() || stripped
}
