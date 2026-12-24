import type { RegistryIndex, RegistryItem } from './types.ts'

export interface ValidationResult {
  ok: boolean
  errors: string[]
  warnings: string[]
}

// Keep in step with RegistryItemType in ./types.ts.
const VALID_TYPES = new Set([
  'component',
  'layout',
  'block',
  'chart',
  'section',
  'flow',
  'editor',
  'theme',
  'style',
  'template',
])
const VALID_SEVERITIES = new Set(['low', 'moderate', 'high', 'critical'])

function ok(warnings: string[] = []): ValidationResult {
  return { ok: true, errors: [], warnings }
}

function fail(errors: string[], warnings: string[] = []): ValidationResult {
  return { ok: false, errors, warnings }
}

/**
 * A registry-supplied path names a location *inside* the adopter's project and
 * nothing else. Everything below reaches `resolve(cwd, target)` on the install
 * path, and `resolve` walks out of the project without complaint for all of
 * them: an absolute POSIX path, a Windows drive letter or UNC prefix, and any
 * `..` segment. The result is handed straight to `writeFileSafe`, so a registry
 * that returns `{ target: "../../.zshrc" }` gets an arbitrary file write on the
 * machine running `cascivo add`.
 *
 * Deliberately string-only (no `node:path`): the check must give the same
 * answer for a Windows-shaped path when it runs on POSIX, which `isAbsolute`
 * does not.
 */
export function isSafeRelativePath(p: unknown): p is string {
  if (typeof p !== 'string' || p === '') return false
  if (p.includes('\0')) return false
  // Absolute POSIX, absolute/UNC Windows, or a drive-relative path.
  if (p.startsWith('/') || p.startsWith('\\')) return false
  if (/^[A-Za-z]:/.test(p)) return false
  return !p.split(/[/\\]/).includes('..')
}

export function validateItem(raw: unknown): ValidationResult {
  if (!raw || typeof raw !== 'object') {
    return fail(['Item must be an object'])
  }
  const obj = raw as Record<string, unknown>
  const errors: string[] = []
  const warnings: string[] = []

  if (obj['schemaVersion'] !== 2) {
    errors.push(`schemaVersion must be 2, got ${JSON.stringify(obj['schemaVersion'])}`)
  }
  if (typeof obj['name'] !== 'string' || !obj['name']) {
    errors.push('name is required and must be a non-empty string')
  } else if (!isSafeRelativePath(obj['name'])) {
    // `add` derives the output directory from the item name, so a `..` here
    // escapes the configured components directory.
    errors.push(
      `name must be a relative path inside the project, got ${JSON.stringify(obj['name'])}`,
    )
  }
  if (!VALID_TYPES.has(obj['type'] as string)) {
    errors.push(
      `type must be one of ${[...VALID_TYPES].join('|')}, got ${JSON.stringify(obj['type'])}`,
    )
  }
  if (typeof obj['description'] !== 'string') {
    errors.push('description is required and must be a string')
  }
  if (typeof obj['version'] !== 'string' || !obj['version']) {
    errors.push('version is required and must be a non-empty string')
  }
  if (!Array.isArray(obj['files'])) {
    errors.push('files is required and must be an array')
  } else {
    for (let i = 0; i < obj['files'].length; i++) {
      const entry: unknown = obj['files'][i]
      if (typeof entry !== 'object' || entry === null) {
        errors.push(`files[${i}] must be an object`)
        continue
      }
      const file = entry as Record<string, unknown>
      if (typeof file['url'] !== 'string' || !file['url']) {
        errors.push(`files[${i}].url is required and must be a non-empty string`)
      }
      // `target` is where the file lands on the adopter's disk. Unvalidated it
      // is an arbitrary-write primitive — see isSafeRelativePath.
      if (file['target'] !== undefined && !isSafeRelativePath(file['target'])) {
        errors.push(
          `files[${i}].target must be a relative path inside the project, got ${JSON.stringify(file['target'])}`,
        )
      }
    }
  }
  if (!Array.isArray(obj['dependencies'])) {
    errors.push('dependencies is required and must be an array')
  }
  if (!Array.isArray(obj['tags'])) {
    errors.push('tags is required and must be an array')
  }

  if (obj['advisories'] !== undefined) {
    if (!Array.isArray(obj['advisories'])) {
      errors.push('advisories must be an array')
    } else {
      const ids = new Set<string>()
      for (const adv of obj['advisories'] as unknown[]) {
        if (!adv || typeof adv !== 'object') {
          errors.push('each advisory must be an object')
          continue
        }
        const a = adv as Record<string, unknown>
        if (typeof a['id'] !== 'string') errors.push('advisory.id must be a string')
        else if (ids.has(a['id'] as string)) errors.push(`advisory id "${a['id']}" is not unique`)
        else ids.add(a['id'] as string)
        if (!VALID_SEVERITIES.has(a['severity'] as string))
          errors.push(`advisory.severity must be one of ${[...VALID_SEVERITIES].join('|')}`)
        if (typeof a['affectedVersions'] !== 'string')
          errors.push('advisory.affectedVersions must be a string')
        if (typeof a['summary'] !== 'string') errors.push('advisory.summary must be a string')
      }
    }
  }

  if (typeof obj['meta'] === 'object' && obj['meta'] !== null) {
    const agent = (obj['meta'] as Record<string, unknown>)['agent']
    if (agent !== undefined) errors.push(...validateAgentMeta(agent))
  }

  const knownKeys = new Set([
    'schemaVersion',
    'name',
    'type',
    'description',
    'category',
    'version',
    'changelog',
    'author',
    'license',
    'homepage',
    'files',
    'install',
    'styles',
    'dependencies',
    'registryDependencies',
    'tags',
    'meta',
    'advisories',
  ])
  for (const key of Object.keys(obj)) {
    if (!knownKeys.has(key)) {
      warnings.push(`Unknown field "${key}" — ignored (forward compat)`)
    }
  }

  return errors.length > 0 ? fail(errors, warnings) : ok(warnings)
}

/** Check a manifest `meta.agent` section from an untrusted payload; returns error messages. */
function validateAgentMeta(raw: unknown): string[] {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return ['meta.agent must be an object']
  }
  const agent = raw as Record<string, unknown>
  const errors: string[] = []
  if (!Array.isArray(agent['actions'])) {
    errors.push('meta.agent.actions is required and must be an array')
  } else {
    agent['actions'].forEach((entry: unknown, i) => {
      if (typeof entry !== 'object' || entry === null) {
        errors.push(`meta.agent.actions[${i}] must be an object`)
        return
      }
      const a = entry as Record<string, unknown>
      for (const key of ['name', 'prop']) {
        if (typeof a[key] !== 'string' || !a[key]) {
          errors.push(`meta.agent.actions[${i}].${key} is required and must be a non-empty string`)
        }
      }
      if (a['args'] !== undefined && typeof a['args'] !== 'string') {
        errors.push(`meta.agent.actions[${i}].args must be a string`)
      }
    })
  }
  for (const flag of ['secret', 'confirm']) {
    if (agent[flag] !== undefined && typeof agent[flag] !== 'boolean') {
      errors.push(`meta.agent.${flag} must be a boolean`)
    }
  }
  return errors
}

/**
 * Validate a fetched registry item and return it typed, or throw.
 *
 * `validateItem` reports; this throws. The install path (`cascivo add`, `view`,
 * `update`, `search`) fetches items over the network from a registry URL the
 * adopter configured — including third-party namespaces resolved through the
 * cascivo.com directory — and every one of those call sites used to reach the
 * payload with a bare `as RegistryItem`. Nothing between the socket and
 * `writeFileSafe` checked a single field.
 */
export function parseItem(raw: unknown, source: string): RegistryItem {
  const result = validateItem(raw)
  if (!result.ok) {
    throw new Error(`Invalid registry item from ${source}:\n  ${result.errors.join('\n  ')}`)
  }
  return raw as RegistryItem
}

export function parseIndex(raw: unknown, source: string): RegistryIndex {
  const result = validateIndex(raw)
  if (!result.ok) {
    throw new Error(`Invalid registry index from ${source}:\n  ${result.errors.join('\n  ')}`)
  }
  return raw as RegistryIndex
}

export function validateIndex(raw: unknown): ValidationResult {
  if (!raw || typeof raw !== 'object') {
    return fail(['Index must be an object'])
  }
  const obj = raw as Record<string, unknown>
  const errors: string[] = []
  const warnings: string[] = []

  if (obj['schemaVersion'] !== 2) {
    errors.push(`schemaVersion must be 2, got ${JSON.stringify(obj['schemaVersion'])}`)
  }
  if (typeof obj['name'] !== 'string' || !obj['name']) {
    errors.push('name is required and must be a non-empty string')
  }
  if (!Array.isArray(obj['items'])) {
    errors.push('items is required and must be an array')
  } else {
    for (let i = 0; i < obj['items'].length; i++) {
      const itemResult = validateItem(obj['items'][i])
      for (const e of itemResult.errors) errors.push(`items[${i}]: ${e}`)
      for (const w of itemResult.warnings) warnings.push(`items[${i}]: ${w}`)
    }
  }

  const knownKeys = new Set(['schemaVersion', 'name', 'homepage', 'items'])
  for (const key of Object.keys(obj)) {
    if (!knownKeys.has(key)) {
      warnings.push(`Unknown field "${key}" — ignored (forward compat)`)
    }
  }

  return errors.length > 0 ? fail(errors, warnings) : ok(warnings)
}

export function parseLegacyRegistry(raw: unknown): RegistryIndex {
  if (!raw || typeof raw !== 'object') throw new Error('Legacy registry must be an object')
  const obj = raw as Record<string, unknown>
  const topVersion = typeof obj['version'] === 'string' ? obj['version'] : '0.0.0'
  const components = Array.isArray(obj['components']) ? obj['components'] : []
  // Blocks live in a separate top-level `blocks` array (the page blocks under
  // packages/components/src/blocks/*). Fold them into items so they get a
  // `/r/<name>.json` and `/r/shadcn/<name>.json` like every component — without
  // this they are installable only via `npx cascivo add block/<name>` and are
  // invisible to the shadcn CLI. Bare block names are prefixed `block/` so the
  // flattened slug is `block-<name>`, matching the older layouts blocks (which
  // already carry that prefix) and the CLI's `block/<name>` addressing.
  const blocks = Array.isArray(obj['blocks']) ? obj['blocks'] : []

  const toItem = (c: Record<string, unknown>, namePrefix = ''): RegistryItem => {
    const rawName = typeof c['name'] === 'string' ? c['name'] : ''
    const name = namePrefix && !rawName.startsWith(namePrefix) ? `${namePrefix}${rawName}` : rawName
    const item: RegistryItem = {
      schemaVersion: 2,
      name,
      type: (c['type'] as RegistryItem['type']) ?? 'component',
      description: typeof c['description'] === 'string' ? c['description'] : '',
      version: topVersion,
      files: Array.isArray(c['files']) ? (c['files'] as string[]).map((url) => ({ url })) : [],
      dependencies: Array.isArray(c['dependencies']) ? (c['dependencies'] as string[]) : [],
      tags: Array.isArray(c['tags']) ? (c['tags'] as string[]) : [],
    }
    if (typeof c['category'] === 'string') item.category = c['category']
    if (typeof c['install'] === 'string') item.install = c['install']
    if (typeof c['styles'] === 'string') item.styles = c['styles']
    // Carry the sibling-component dependency graph so the shadcn projection can
    // turn it into resolvable install URLs (`npx shadcn add <url>` fetches these
    // transitively). Without this, an item like `dropdown` would install without
    // its `popover`/`use-popover` deps.
    if (Array.isArray(c['registryDependencies'])) {
      item.registryDependencies = c['registryDependencies'] as string[]
    }
    if (c['meta']) item.meta = c['meta'] as RegistryItem['meta']
    return item
  }

  return {
    schemaVersion: 2,
    name: 'cascivo',
    homepage: 'https://cascivo.com',
    items: [
      ...(components as Record<string, unknown>[]).map((c) => toItem(c)),
      ...(blocks as Record<string, unknown>[]).map((c) => toItem(c, 'block/')),
    ],
  }
}
