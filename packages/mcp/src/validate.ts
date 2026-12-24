// Inlined from @cascivo/render — avoids a Node.js binary depending on React components at runtime.
// Component name validation uses the registry (passed by caller) instead of the React component map.

import type { GrammarProp, ViewGrammar } from './grammar.js'

export interface ValidationError {
  path: string
  message: string
}

export interface ComponentNode {
  component: string
  props?: Record<string, unknown>
  bind?: Record<string, string>
  events?: Record<string, string>
  children?: ComponentNode[] | string
}

export interface ViewConfig {
  $schema?: string
  version?: 1
  state?: Record<string, string | number | boolean | null>
  view: {
    regions: Record<string, ComponentNode[]>
  }
}

const DATA_REF_RE = /^\$data\./
const STATE_REF_RE = /^\$state\./
const ACTION_REF_RE = /^\$actions\./
const STATE_SET_RE = /^\$state\.set\./
const STATE_TOGGLE_RE = /^\$state\.toggle\./

interface StateInfo {
  keys: Set<string>
  booleans: Set<string>
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const MAX_DEPTH = 100
const MAX_NODES = 10_000

/** Component name → prop name → prop, from the bound vocabulary. */
type PropIndex = ReadonlyMap<string, ReadonlyMap<string, GrammarProp>>

interface Checks {
  componentNames: ReadonlySet<string>
  registryNames: ReadonlySet<string> | undefined
  props: PropIndex | undefined
  state: StateInfo
  nodes: number
  errors: ValidationError[]
  warnings: ValidationError[]
}

function indexGrammar(grammar: ViewGrammar): PropIndex {
  return new Map(
    grammar.components.map((c) => [c.name, new Map(c.props.map((p) => [p.name, p]))] as const),
  )
}

/** A TranslationRef ({ $t }) resolves to a string at render time, so any string prop takes one. */
function isTranslationRef(value: unknown): boolean {
  return typeof value === 'object' && value !== null && '$t' in value
}

/**
 * A value outside a prop's enum renders as a broken component, so it is an error. An unknown prop
 * is only a warning: manifests do not list every pass-through prop (`className`, `aria-*`).
 */
function checkProps(
  componentName: string,
  props: unknown,
  path: string,
  known: ReadonlyMap<string, GrammarProp>,
  checks: Checks,
): void {
  if (typeof props !== 'object' || props === null || Array.isArray(props)) return
  for (const [key, value] of Object.entries(props as Record<string, unknown>)) {
    const prop = known.get(key)
    if (!prop) {
      const suggestion = closestName(key, [...known.keys()])
      checks.warnings.push({
        path: `${path}.props.${key}`,
        message: `Unknown prop "${key}" on ${componentName}.${suggestion ? ` Did you mean "${suggestion}"?` : ''}`,
      })
      continue
    }
    if (!prop.enum || isTranslationRef(value)) continue
    if (typeof value !== 'string' || !prop.enum.includes(value)) {
      checks.errors.push({
        path: `${path}.props.${key}`,
        message: `Invalid value ${JSON.stringify(value)} for ${componentName}.${key}. Valid values: ${prop.enum.join(', ')}.`,
      })
    }
  }
}

function closestName(name: string, candidates: string[]): string | undefined {
  const target = name.toLowerCase()
  let best: string | undefined
  let bestDist = 3
  for (const candidate of candidates) {
    const dist = levenshtein(target, candidate.toLowerCase())
    if (dist < bestDist) {
      bestDist = dist
      best = candidate
    }
  }
  return best
}

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  )
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i]![j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1]![j - 1]!
          : 1 + Math.min(dp[i - 1]![j]!, dp[i]![j - 1]!, dp[i - 1]![j - 1]!)
    }
  }
  return dp[m]![n]!
}

function validateNode(node: unknown, path: string, checks: Checks, depth = 0): void {
  const { errors, componentNames, registryNames, state } = checks
  if (depth > MAX_DEPTH) {
    errors.push({ path, message: `Component nesting exceeds maximum depth ${MAX_DEPTH}` })
    return
  }
  checks.nodes++
  if (checks.nodes > MAX_NODES) {
    if (checks.nodes === MAX_NODES + 1) {
      errors.push({ path, message: `View exceeds maximum of ${MAX_NODES} component nodes` })
    }
    return
  }
  if (!isObject(node)) {
    errors.push({ path, message: 'Expected a component node object' })
    return
  }
  const n = node
  const rawComponent = n['component']
  const validComponent = typeof rawComponent === 'string' && rawComponent.length > 0
  if (!validComponent) {
    errors.push({ path: `${path}.component`, message: 'component must be a non-empty string' })
  }
  const componentName = validComponent ? rawComponent : ''
  const knownComponent = validComponent && componentNames.has(componentName)
  if (validComponent && !knownComponent && registryNames?.has(componentName)) {
    errors.push({
      path: `${path}.component`,
      message: `"${componentName}" is a cascivo component, but <CascivoView> cannot render it. Use a renderable component (get_view_grammar lists them), or write this part as TSX.`,
    })
  } else if (validComponent && !knownComponent) {
    const suggestion = closestName(componentName, [...componentNames])
    const hint = suggestion ? ` Did you mean "${suggestion}"?` : ''
    errors.push({
      path: `${path}.component`,
      message: `Unknown component "${componentName}".${hint}`,
    })
  }

  const rawProps = n['props']
  if (rawProps !== undefined && !isObject(rawProps)) {
    errors.push({ path: `${path}.props`, message: 'props must be an object' })
  }
  const known = knownComponent ? checks.props?.get(componentName) : undefined
  if (known) checkProps(componentName, rawProps, path, known, checks)

  const rawBind = n['bind']
  const nodeBind = isObject(rawBind) ? rawBind : {}
  if (rawBind !== undefined && !isObject(rawBind)) {
    errors.push({ path: `${path}.bind`, message: 'bind must be an object of string references' })
  }
  for (const [key, value] of Object.entries(nodeBind)) {
    if (typeof value !== 'string' || (!DATA_REF_RE.test(value) && !STATE_REF_RE.test(value))) {
      errors.push({
        path: `${path}.bind.${key}`,
        message: `bind values must start with "$data." or "$state." — got "${value}"`,
      })
    } else if (STATE_REF_RE.test(value) && !state.keys.has(value.slice('$state.'.length))) {
      errors.push({
        path: `${path}.bind.${key}`,
        message: `Unknown state key "${value.slice('$state.'.length)}" — declare it in the top-level "state" object.`,
      })
    }
  }

  const rawEvents = n['events']
  const nodeEvents = isObject(rawEvents) ? rawEvents : {}
  if (rawEvents !== undefined && !isObject(rawEvents)) {
    errors.push({
      path: `${path}.events`,
      message: 'events must be an object of string references',
    })
  }
  for (const [key, value] of Object.entries(nodeEvents)) {
    const isSet = typeof value === 'string' && STATE_SET_RE.test(value)
    const isToggle = typeof value === 'string' && STATE_TOGGLE_RE.test(value)
    if (typeof value !== 'string' || (!ACTION_REF_RE.test(value) && !isSet && !isToggle)) {
      errors.push({
        path: `${path}.events.${key}`,
        message: `events values must start with "$actions.", "$state.set." or "$state.toggle." — got "${value}"`,
      })
    } else if (isSet || isToggle) {
      const stateKey = value.slice((isToggle ? '$state.toggle.' : '$state.set.').length)
      if (!state.keys.has(stateKey)) {
        errors.push({
          path: `${path}.events.${key}`,
          message: `Unknown state key "${stateKey}" — declare it in the top-level "state" object.`,
        })
      } else if (isToggle && !state.booleans.has(stateKey)) {
        errors.push({
          path: `${path}.events.${key}`,
          message: `"$state.toggle.${stateKey}" requires a boolean initial value in "state".`,
        })
      }
    }
  }

  const children = n['children']
  if (Array.isArray(children)) {
    children.forEach((child, index) =>
      validateNode(child, `${path}.children[${index}]`, checks, depth + 1),
    )
  } else if (isObject(children)) {
    if (typeof children['$t'] !== 'string' || children['$t'].length === 0) {
      errors.push({ path: `${path}.children.$t`, message: '$t must be a non-empty string' })
    }
    if (children['params'] !== undefined && !isObject(children['params'])) {
      errors.push({ path: `${path}.children.params`, message: 'params must be an object' })
    }
  } else if (children !== undefined && typeof children !== 'string') {
    errors.push({
      path: `${path}.children`,
      message: 'children must be a string, TranslationRef, or an array of component nodes',
    })
  }
}

/** Validate a ViewConfig object. Component names are checked against the provided set. */
/**
 * `componentNames` is what the view may use. `registryNames`, when given, lets a name that is a
 * real component but outside `componentNames` be reported as such, not as an unknown name.
 * `grammar`, when given, checks each node's props: a value outside an enum is an error, an unknown
 * prop a warning (`warnings` is present only when there is one).
 */
export function validateView(
  config: unknown,
  componentNames: ReadonlySet<string>,
  registryNames?: ReadonlySet<string>,
  grammar?: ViewGrammar,
): { valid: boolean; errors: ValidationError[]; warnings?: ValidationError[] } {
  const errors: ValidationError[] = []

  if (!isObject(config)) {
    return { valid: false, errors: [{ path: '', message: 'Config must be an object' }] }
  }

  const c = config
  if (c['version'] !== undefined && c['version'] !== 1) {
    errors.push({ path: 'version', message: 'version must be 1' })
  }
  if (c['$schema'] !== undefined && typeof c['$schema'] !== 'string') {
    errors.push({ path: '$schema', message: '$schema must be a string' })
  }

  // View-local state: optional object of primitive initial values.
  const state: StateInfo = { keys: new Set(), booleans: new Set() }
  const rawState = c['state']
  if (rawState !== undefined) {
    if (!isObject(rawState)) {
      errors.push({ path: 'state', message: 'state must be an object of primitive values' })
    } else {
      for (const [key, value] of Object.entries(rawState)) {
        const t = value === null ? 'null' : typeof value
        if (
          (t !== 'string' && t !== 'number' && t !== 'boolean' && t !== 'null') ||
          (typeof value === 'number' && !Number.isFinite(value))
        ) {
          errors.push({
            path: `state.${key}`,
            message: `state values must be string, number, boolean, or null — got ${t}.`,
          })
          continue
        }
        state.keys.add(key)
        if (t === 'boolean') state.booleans.add(key)
      }
    }
  }

  const view = c['view']

  if (!isObject(view)) {
    return {
      valid: false,
      errors: [...errors, { path: 'view', message: 'view must be an object' }],
    }
  }

  const regions = view['regions']

  if (!isObject(regions)) {
    errors.push({ path: 'view.regions', message: 'view.regions must be an object' })
    return { valid: false, errors }
  }

  const checks: Checks = {
    componentNames,
    registryNames,
    props: grammar ? indexGrammar(grammar) : undefined,
    state,
    nodes: 0,
    errors,
    warnings: [],
  }
  for (const [regionName, nodes] of Object.entries(regions)) {
    if (!Array.isArray(nodes)) {
      errors.push({
        path: `view.regions.${regionName}`,
        message: `Region "${regionName}" must be an array of component nodes`,
      })
      continue
    }
    for (let i = 0; i < nodes.length; i++) {
      validateNode(nodes[i], `view.regions.${regionName}[${i}]`, checks)
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    ...(checks.warnings.length > 0 ? { warnings: checks.warnings } : {}),
  }
}
