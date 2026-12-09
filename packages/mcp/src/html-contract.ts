import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ELEMENTS, type HtmlElement } from './elements.generated.js'

/**
 * The markup side of a unit for `get_component {target: "html"}`: its `cv-*` classes and anatomy
 * from `@cascivo/css/contract.json`, and the `@cascivo/elements` custom element that enhances it.
 * An agent writing HTML for htmx, Solid or a server template needs these, not the React props.
 */
const HERE = dirname(fileURLToPath(import.meta.url))

/** The fields of `@cascivo/css/contract.json` (format 1) this tool passes on. */
interface ContractUnit {
  name: string
  tier: string
  alias: string
  classes: Record<string, string>
  anatomy?: unknown
}

export interface Contract {
  units: Record<string, ContractUnit>
}

let cached: Contract | null | undefined

/** Narrow the parsed file to what this tool reads; anything else counts as no contract. */
function parseContract(raw: unknown): Contract | null {
  if (typeof raw !== 'object' || raw === null) return null
  const units = (raw as { units?: unknown }).units
  if (typeof units !== 'object' || units === null) return null
  const out: Record<string, ContractUnit> = {}
  for (const [key, value] of Object.entries(units)) {
    if (typeof value !== 'object' || value === null) continue
    const u = value as Record<string, unknown>
    if (typeof u['name'] !== 'string' || typeof u['alias'] !== 'string') continue
    if (typeof u['classes'] !== 'object' || u['classes'] === null) continue
    out[key] = {
      name: u['name'],
      tier: typeof u['tier'] === 'string' ? u['tier'] : 'static',
      alias: u['alias'],
      classes: u['classes'] as Record<string, string>,
      ...(u['anatomy'] !== undefined ? { anatomy: u['anatomy'] } : {}),
    }
  }
  return { units: out }
}

/**
 * The contract bundled next to the built server (postbuild copies it), else the monorepo's
 * `packages/css/contract.json`. Null when neither is present.
 */
export function loadContract(): Contract | null {
  if (cached !== undefined) return cached
  const candidates = [join(HERE, 'contract.json'), join(HERE, '..', '..', 'css', 'contract.json')]
  const file = candidates.find((p) => existsSync(p))
  cached = file ? parseContract(JSON.parse(readFileSync(file, 'utf8')) as unknown) : null
  return cached
}

export interface HtmlContract {
  name: string
  /** Contract unit key, the `<unit>` in `cv-<unit>-<part>`. */
  unit: string
  tier?: string
  alias?: string
  classes?: Record<string, string>
  anatomy?: unknown
  element?: Omit<HtmlElement, 'unit'> | undefined
  guide: string
}

const kebab = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

/**
 * The HTML contract of the component with display name `name`, or undefined when it has neither
 * contract classes nor a custom element.
 */
export function htmlContract(name: string, contract: Contract | null): HtmlContract | undefined {
  const units = contract?.units ?? {}
  const unit = Object.keys(units).find((k) => units[k]?.name === name) ?? kebab(name)
  const u = units[unit]
  const found = ELEMENTS.find((e) => e.unit === unit)
  if (!u && !found) return undefined
  const element = found && {
    tag: found.tag,
    description: found.description,
    formAssociated: found.formAssociated,
    attributes: found.attributes,
    events: found.events,
  }
  return {
    name,
    unit,
    ...(u
      ? {
          tier: u.tier,
          alias: u.alias,
          classes: u.classes,
          ...(u.anatomy !== undefined ? { anatomy: u.anatomy } : {}),
        }
      : {}),
    ...(element ? { element } : {}),
    guide: 'get_guide contract',
  }
}
