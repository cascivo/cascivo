import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface PropMeta {
  name: string
  type: string
  required?: boolean
  default?: string
  description?: string
}

export interface ComponentMeta {
  name: string
  description: string
  category: string
  props: PropMeta[]
  [key: string]: unknown
}

export interface RegistryEntry {
  name: string
  type?: string
  meta: ComponentMeta
  [key: string]: unknown
}

export interface Registry {
  version: string
  components: RegistryEntry[]
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertRegistry(raw: unknown): asserts raw is Registry {
  if (!isObject(raw) || typeof raw['version'] !== 'string' || !Array.isArray(raw['components'])) {
    throw new Error('Invalid registry: expected version and a components array')
  }
  raw['components'].forEach((entry, index) => {
    const path = `components[${index}]`
    if (!isObject(entry) || typeof entry['name'] !== 'string' || !isObject(entry['meta'])) {
      throw new Error(`Invalid registry: ${path} must have a name and meta object`)
    }
    const meta = entry['meta']
    if (
      typeof meta['name'] !== 'string' ||
      typeof meta['description'] !== 'string' ||
      typeof meta['category'] !== 'string' ||
      !Array.isArray(meta['props'])
    ) {
      throw new Error(`Invalid registry: ${path}.meta is incomplete`)
    }
    meta['props'].forEach((prop, propIndex) => {
      if (
        !isObject(prop) ||
        typeof prop['name'] !== 'string' ||
        typeof prop['type'] !== 'string' ||
        (prop['required'] !== undefined && typeof prop['required'] !== 'boolean') ||
        (prop['default'] !== undefined && typeof prop['default'] !== 'string') ||
        (prop['description'] !== undefined && typeof prop['description'] !== 'string')
      ) {
        throw new Error(`Invalid registry: ${path}.meta.props[${propIndex}] is invalid`)
      }
    })
  })
}

export function parseRegistry(raw: unknown): Registry {
  assertRegistry(raw)
  return raw
}

const HERE = dirname(fileURLToPath(import.meta.url))

function resolveRegistryPath(): string {
  const envPath = process.env['CASCADE_REGISTRY_PATH']
  const candidates = [
    ...(envPath ? [envPath] : []),
    join(HERE, 'registry.json'),
    join(HERE, '..', '..', '..', 'registry.json'),
    join(HERE, '..', '..', 'registry.json'),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  throw new Error(`registry.json not found. Checked: ${candidates.join(', ')}`)
}

let _registry: Registry | null = null

function getRegistry(): Registry {
  if (_registry) return _registry
  const path = resolveRegistryPath()
  _registry = parseRegistry(JSON.parse(readFileSync(path, 'utf-8')) as unknown)
  return _registry
}

export function componentByName(name: string): RegistryEntry | undefined {
  const target = name.toLowerCase()
  return getRegistry().components.find(
    (c) => c.name.toLowerCase() === target || c.meta.name.toLowerCase() === target,
  )
}

export function knownComponentNames(): string[] {
  return getRegistry().components.map((c) => c.meta.name)
}
