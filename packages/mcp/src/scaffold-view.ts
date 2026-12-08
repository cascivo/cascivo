import type { ViewConfig } from './validate.js'
import { validateView } from './validate.js'
import { resolveName, type Registry } from './registry.js'
import { RENDERABLE, buildGrammar, formatGrammar } from './grammar.js'
import { selectComponent, type SelectCandidate } from './select.js'

interface ScaffoldViewInput {
  description: string
  components?: string[]
}

// A page description names an archetype ("login", "settings", "dashboard") more often than the
// components it needs, and the component docs rarely mention archetypes: ranked on its words alone,
// "settings page" gave PageHeader and Pagination. An archetype seeds its usual controls; the
// ranking of the description fills the rest.
const ARCHETYPES: readonly { pattern: RegExp; components: readonly string[] }[] = [
  {
    pattern: /\b(log-?in|sign-?in|sign-?up|register|auth)/,
    components: ['Input', 'Button', 'Checkbox'],
  },
  {
    pattern: /\b(settings|preferences|account|profile)\b/,
    components: ['Toggle', 'Select', 'Input', 'Button'],
  },
  {
    pattern: /\b(dashboard|overview|analytics|metrics|kpi|admin)/,
    components: ['Stat', 'Card', 'DataTable', 'Progress'],
  },
]

const MAX_PICKS = 4

/** Rank-only candidates from the registry, for when the context bundle is unavailable. */
function registryCandidates(registry: Registry): SelectCandidate[] {
  return registry.components.map((c) => ({
    name: c.meta.name,
    category: c.category,
    description: c.description,
    intent: { whenToUse: [], whenNotToUse: [], antiPatterns: [], related: [] },
    contextUrl: '',
    aliases: c.aliases ?? [],
    tags: c.tags,
  }))
}

/** The renderable components the `select_component` ranking puts first for a description. */
function pickComponents(
  description: string,
  registry: Registry,
  candidates: readonly SelectCandidate[] | undefined,
  explicit?: string[],
): string[] {
  if (explicit && explicit.length > 0) {
    return explicit.map((c) => resolveName(registry, c)?.meta.name ?? c)
  }
  const d = description.toLowerCase()
  const seeded = ARCHETYPES.filter((a) => a.pattern.test(d)).flatMap((a) => a.components)
  const renderable = (candidates ?? registryCandidates(registry)).filter((c) =>
    RENDERABLE.has(c.name),
  )
  const ranked = selectComponent(description, renderable).map((r) => r.name)
  return [...new Set([...seeded, ...ranked])].slice(0, MAX_PICKS)
}

function makeNode(
  componentName: string,
  registry: Registry,
): { component: string; props?: Record<string, string | number | boolean> } {
  const entry = resolveName(registry, componentName)
  if (!entry) return { component: componentName }
  const props: Record<string, string | number | boolean> = {}
  for (const prop of entry.meta.props ?? []) {
    if (prop.required && prop.default !== undefined) {
      props[prop.name] = prop.default
    } else if (
      prop.default !== undefined &&
      ['string', 'number', 'boolean'].includes(typeof prop.default)
    ) {
      // Skip defaults that are complex
    }
  }
  return Object.keys(props).length > 0
    ? { component: entry.meta.name, props }
    : { component: entry.meta.name }
}

/**
 * `candidates` are the context entries `select_component` ranks (`withRegistryHints`); without
 * them the ranking uses registry names, tags and descriptions only.
 */
export function scaffoldView(
  input: ScaffoldViewInput,
  registry: Registry,
  candidates?: readonly SelectCandidate[],
): {
  config: ViewConfig
  errors: { path: string; message: string }[]
  /** Bound-vocabulary grammar (v40 T1) for the scaffolded components, so a caller gets both a starter scaffold and the allowed props/enums to refine it. */
  grammar: string
  /** Set when nothing matched the description: the view is empty rather than padded. */
  hint?: string
} {
  const componentNames = pickComponents(input.description, registry, candidates, input.components)

  const config: ViewConfig = {
    $schema:
      'https://raw.githubusercontent.com/cascivo/cascivo/main/packages/render/schema/view.v1.json',
    version: 1,
    view: {
      regions: {
        main: componentNames.map((name) => makeNode(name, registry)),
      },
    },
  }

  const registryNames = new Set(registry.components.map((c) => c.meta.name))
  const { errors } = validateView(config, RENDERABLE, registryNames)
  if (componentNames.length === 0) {
    const hint =
      'No renderable component matched the description. Name the components to include, or find them with select_component or get_view_grammar.'
    return { config, errors, grammar: '', hint }
  }
  const grammar = formatGrammar(buildGrammar(registry, componentNames))
  return { config, errors, grammar }
}
