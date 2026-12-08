import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { CascadeConfig } from '../utils/config.js'
import { fetchRegistry, type RegistryComponent } from '../utils/registry.js'

export interface ListOptions {
  installed?: boolean
  /** Print the rows as a JSON array on stdout, with no table, headers or tip. */
  json?: boolean
}

export interface FormatOptions {
  /** Terminal width: the description column is cut to fit. Omit for full rows. */
  width?: number
}

/** The narrowest a truncated description gets, however wide the other columns are. */
const MIN_DESCRIPTION = 16

/** One `list --json` row: what an agent needs to pick an entry, no manifest. */
export interface ListRow {
  name: string
  type?: string
  category: string
  version: string
  description: string
  aliases?: string[]
  install?: string
  deprecated?: { since: string; replacement: string; note?: string }
}

export function listRows(components: RegistryComponent[]): ListRow[] {
  return components.map((c) => ({
    name: c.name,
    ...(c.type ? { type: c.type } : {}),
    category: c.category,
    version: c.version,
    description: c.description,
    ...(c.aliases?.length ? { aliases: c.aliases } : {}),
    ...(c.install ? { install: c.install } : {}),
    ...(c.deprecated ? { deprecated: c.deprecated } : {}),
  }))
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

const TYPE_LABELS: Record<string, string> = {
  component: 'Components',
  layout: 'Layouts (copy-paste)',
  block: 'Blocks (copy-paste)',
  section: 'Sections (copy-paste)',
  chart: 'Charts (npm: @cascivo/charts)',
  flow: 'Flow (npm: @cascivo/flow)',
  editor: 'Editor (npm: @cascivo/editor)',
}

/**
 * Deprecation marker for the listing.
 *
 * Shown at DISCOVERY time on purpose. `overflow-menu` carried a `@deprecated` JSDoc in its
 * source for months, which an adopter only meets after they have already vendored the file —
 * and it pointed at an import path that cannot resolve on either install path.
 */
export function deprecationSuffix(c: RegistryComponent): string {
  return c.deprecated ? `  ⚠ deprecated → ${c.deprecated.replacement}` : ''
}

/** Render a group of entries as an aligned text table (no section header). */
function formatGroup(entries: RegistryComponent[], opts: FormatOptions = {}): string {
  const headers = ['Name', 'Category', 'Description'] as const
  const nameWidth = Math.max(headers[0].length, ...entries.map((c) => c.name.length))
  const categoryWidth = Math.max(headers[1].length, ...entries.map((c) => c.category.length))
  const budget =
    opts.width === undefined
      ? Number.POSITIVE_INFINITY
      : Math.max(MIN_DESCRIPTION, opts.width - nameWidth - categoryWidth - 4)
  const rows = entries.map((c) => {
    const suffix = deprecationSuffix(c)
    return [c.name, c.category, truncate(c.description, budget - suffix.length) + suffix] as const
  })
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)))

  const line = (cells: readonly string[]) =>
    cells
      .map((cell, i) => cell.padEnd(widths[i] ?? cell.length))
      .join('  ')
      .trimEnd()

  const sep = widths.map((w) => '-'.repeat(w)).join('  ')
  return [line(headers), sep, ...rows.map(line)].join('\n')
}

/** Render the component list as an aligned text table, grouped by type. */
export function formatList(components: RegistryComponent[], opts: FormatOptions = {}): string {
  if (components.length === 0) return 'No components found.'

  // Determine whether any entry has an explicit type — if not, render flat.
  const hasTypes = components.some((c) => c.type !== undefined)
  if (!hasTypes) return formatGroup(components, opts)

  // Group by type, preserving insertion order of first occurrence.
  const groups = new Map<string, RegistryComponent[]>()
  for (const c of components) {
    const key = c.type ?? 'component'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(c)
  }

  const sections: string[] = []
  for (const [key, entries] of groups) {
    const label = TYPE_LABELS[key] ?? key
    sections.push(`${label}\n${formatGroup(entries, opts)}`)
  }
  return sections.join('\n\n')
}

export async function list(config: CascadeConfig, options: ListOptions = {}): Promise<void> {
  const registry = await fetchRegistry(config.registry, { cache: true })
  let components = registry.components

  if (options.installed) {
    components = components.filter((c) => {
      const outputName = c.name.includes('/') ? c.name.split('/').pop()! : c.name
      return existsSync(join(process.cwd(), config.outputDir, outputName))
    })
  }

  if (options.json) {
    console.log(JSON.stringify(listRows(components), null, 2))
    return
  }

  // Cut to the terminal only when one is there: piped output keeps whole rows.
  const width = process.stdout.isTTY ? process.stdout.columns || 80 : undefined
  console.log(formatList(components, width === undefined ? {} : { width }))
  console.log(
    '\nTip: install any entry by its bare name — `cascivo add flex` resolves to ' +
      '`layout/flex`. Layout primitives (Flex, Grid, AutoGrid, Columns, Spacer, ' +
      'Center) replace inline-style layout; see docs/cookbooks/layout-and-spacing.md.',
  )
}
