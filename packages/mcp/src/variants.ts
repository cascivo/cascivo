import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { CASCIVO_HOST } from './host.js'
import { parsePayload, parseResponsePayload } from './payload.js'

export interface VariantToken {
  name: string
  layer: 'primitive' | 'semantic' | 'component'
  group: string
  role?: string
  slot?: string
  byTheme: Record<string, string | null>
}

export interface VariantMatrix {
  generatedAt: string
  themes: string[]
  families: Record<string, Record<string, string>>
  tokens: VariantToken[]
}

const variantMatrixSchema = z.looseObject({
  generatedAt: z.string(),
  themes: z.array(z.string()),
  families: z.record(z.string(), z.record(z.string(), z.string())),
  tokens: z.array(
    z.looseObject({
      name: z.string(),
      layer: z.enum(['primitive', 'semantic', 'component']),
      group: z.string(),
      role: z.string().optional(),
      slot: z.string().optional(),
      byTheme: z.record(z.string(), z.string().nullable()),
    }),
  ),
})

export function parseVariantMatrix(raw: unknown): VariantMatrix {
  return parsePayload<VariantMatrix>(variantMatrixSchema, raw, 'variant matrix')
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

const HERE = dirname(fileURLToPath(import.meta.url))
const BASE_URL = CASCIVO_HOST

export async function loadVariantMatrix(fetchFn?: FetchFn): Promise<VariantMatrix> {
  const localPaths = [
    join(HERE, '..', '..', '..', 'apps', 'site', 'public', 'tokens.variants.json'),
    join(HERE, 'tokens.variants.json'),
  ]
  for (const p of localPaths) {
    if (existsSync(p)) {
      return parseVariantMatrix(JSON.parse(readFileSync(p, 'utf8')) as unknown)
    }
  }
  const url = `${BASE_URL}/tokens.variants.json`
  const fn = fetchFn ?? fetch
  const res = await fn(url)
  if (!res.ok) throw new Error(`Failed to fetch variant matrix: ${res.status}`)
  return parseResponsePayload<VariantMatrix>(variantMatrixSchema, res, 'variant matrix')
}
