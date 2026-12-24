import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { CASCIVO_HOST } from './host.js'
import { parsePayload, parseResponsePayload } from './payload.js'

export interface TokenCatalogEntry {
  name: string
  value: string
  layer: 'primitive' | 'semantic' | 'component'
  group: string
  resolvedDefault: string | null
  resolvesPerTheme: boolean
  /** True unless this token is a backwards-compat alias of another (canonical) token. */
  canonical?: boolean
  /** When this token is an alias, the canonical token name to prefer instead. */
  aliasOf?: string
}

export interface TokenCatalog {
  generatedAt: string
  count: number
  tokens: TokenCatalogEntry[]
}

const tokenCatalogSchema = z.looseObject({
  generatedAt: z.string(),
  count: z.number().finite(),
  tokens: z.array(
    z.looseObject({
      name: z.string(),
      value: z.string(),
      layer: z.enum(['primitive', 'semantic', 'component']),
      group: z.string(),
      resolvedDefault: z.string().nullable(),
      resolvesPerTheme: z.boolean(),
      canonical: z.boolean().optional(),
      aliasOf: z.string().optional(),
    }),
  ),
})

export function parseTokenCatalog(raw: unknown): TokenCatalog {
  return parsePayload<TokenCatalog>(tokenCatalogSchema, raw, 'token catalog')
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

const HERE = dirname(fileURLToPath(import.meta.url))
const CATALOG_BASE_URL = CASCIVO_HOST

export async function loadTokenCatalog(fetchFn?: FetchFn): Promise<TokenCatalog> {
  const localPaths = [
    join(HERE, '..', '..', '..', 'apps', 'site', 'public', 'tokens.catalog.json'),
    join(HERE, 'tokens.catalog.json'),
  ]
  for (const p of localPaths) {
    if (existsSync(p)) {
      return parseTokenCatalog(JSON.parse(readFileSync(p, 'utf8')) as unknown)
    }
  }
  const url = `${CATALOG_BASE_URL}/tokens.catalog.json`
  const fn = fetchFn ?? fetch
  const res = await fn(url)
  if (!res.ok) throw new Error(`Failed to fetch token catalog: ${res.status}`)
  return parseResponsePayload<TokenCatalog>(tokenCatalogSchema, res, 'token catalog')
}
