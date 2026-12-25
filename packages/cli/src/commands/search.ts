import type { CascadeConfig } from '../utils/config.js'
import { fetchRegistry } from '../utils/registry.js'
import { fetchJson } from '../utils/http.js'
import { suggestNames } from '../utils/suggest.js'
import { parseItem } from '@cascivo/registry'
import type { RegistryItem } from '@cascivo/registry'

interface SearchResult {
  name: string
  version: string
  description: string
  registry?: string
}

function matchesQuery(
  item: Pick<RegistryItem, 'name' | 'description' | 'tags'>,
  query: string,
): boolean {
  const q = query.toLowerCase()
  return (
    item.name.toLowerCase().includes(q) ||
    item.description.toLowerCase().includes(q) ||
    item.tags.some((t) => t.toLowerCase().includes(q))
  )
}

export async function search(args: string[], config: CascadeConfig): Promise<void> {
  const nsFlag = args.indexOf('--registry')
  const registryFilter = nsFlag !== -1 ? args[nsFlag + 1] : undefined
  const json = args.includes('--json')
  const queryParts = args.filter(
    (a, i) => a !== '--registry' && a !== '--json' && args[i - 1] !== '--registry',
  )
  const query = queryParts.join(' ').trim()

  if (!query) {
    console.error('Usage: cascivo search <query> [--registry @ns] [--json]')
    process.exitCode = 1
    return
  }

  const results: SearchResult[] = []
  // Every name the default registry answers to, for a "did you mean" when nothing matches.
  const known: string[] = []

  if (!registryFilter) {
    // Search default registry
    const registry = await fetchRegistry(config.registry, { cache: true })
    for (const c of registry.components) {
      known.push(c.name, ...(c.aliases ?? []))
      if (matchesQuery(c, query)) {
        results.push({ name: c.name, version: c.version, description: c.description })
      }
    }
  }

  // Search configured namespace registries
  const registries = config.registries ?? {}
  for (const [ns, nsCfg] of Object.entries(registries)) {
    if (registryFilter && ns !== registryFilter) continue
    try {
      const template = typeof nsCfg === 'string' ? nsCfg : nsCfg.url
      const indexUrl = template.replace(/{name}[^$]*$/, '').replace(/\/$/, '') + '/registry.json'
      const raw: unknown = await fetchJson(indexUrl)
      const entries =
        typeof raw === 'object' && raw !== null && Array.isArray((raw as { items?: unknown }).items)
          ? ((raw as { items: unknown[] }).items ?? [])
          : []
      // Search is read-only and lists many registries at once, so one malformed
      // entry skips rather than failing the whole query.
      for (const [index, entry] of entries.entries()) {
        let item: RegistryItem
        try {
          item = parseItem(entry, `${indexUrl}#items[${index}]`)
        } catch {
          continue
        }
        if (matchesQuery(item, query)) {
          results.push({
            name: `${ns}/${item.name}`,
            version: item.version,
            description: item.description,
            registry: ns,
          })
        }
      }
    } catch {
      console.warn(`  [warn] Could not search ${ns} registry`)
    }
  }

  if (json) {
    console.log(JSON.stringify(results, null, 2))
    return
  }

  if (results.length === 0) {
    const near = suggestNames(query, known)
    console.log(
      near.length > 0
        ? `No results found. Did you mean: ${near.join(', ')}?`
        : 'No results found. Run "cascivo list" to see every component.',
    )
    return
  }

  for (const r of results) {
    const reg = r.registry ? ` (${r.registry})` : ''
    console.log(`${r.name}@${r.version}${reg} — ${r.description}`)
  }
}
