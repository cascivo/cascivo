import type { ViewConfig } from './types'
import { componentNames } from './component-names'
import { checkPropValue, checkUrls, closestName, primitiveOf } from './prop-check'
import { propSchemas, type PropSchema } from './prop-schemas'
import type { ValidationError } from './prop-check'

export type { ValidationError }

const DATA_REF_RE = /^\$data\./
const STATE_REF_RE = /^\$state\./
const ACTION_REF_RE = /^\$actions\./
const STATE_SET_RE = /^\$state\.set\./
const STATE_TOGGLE_RE = /^\$state\.toggle\./

/** Declared view-local state: the set of keys and the subset with boolean initial values. */
interface StateInfo {
  keys: Set<string>
  booleans: Set<string>
}

/**
 * Validate a node's `props` against its component's manifest schema: unknown
 * prop (with a Levenshtein "did you mean"), out-of-enum value, and primitive
 * type mismatch. Bound/event props are skipped (they resolve at runtime), as
 * are complex/unconstrained props and TranslationRef values.
 */
function validateProps(
  props: Record<string, unknown>,
  schema: PropSchema[],
  skip: Set<string>,
  componentName: string,
  path: string,
  errors: ValidationError[],
): void {
  const byName = new Map(schema.map((p) => [p.name, p]))
  const propNames = schema.map((p) => p.name)
  for (const [key, value] of Object.entries(props)) {
    if (skip.has(key)) continue
    const prop = byName.get(key)
    if (!prop) {
      const suggestion = closestName(key, propNames)
      const hint = suggestion ? ` Did you mean "${suggestion}"?` : ''
      errors.push({
        path: `${path}.props.${key}`,
        message: `Unknown prop "${key}" for component "${componentName}".${hint}`,
      })
      continue
    }
    checkPropValue(prop, value, `${path}.props.${key}`, key, errors)
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const MAX_DEPTH = 100
const MAX_NODES = 10_000

function validateTranslationRef(
  value: Record<string, unknown>,
  path: string,
  errors: ValidationError[],
): void {
  if (typeof value['$t'] !== 'string' || value['$t'].length === 0) {
    errors.push({ path: `${path}.$t`, message: '$t must be a non-empty string' })
  }
  const params = value['params']
  if (params === undefined) return
  if (!isObject(params)) {
    errors.push({ path: `${path}.params`, message: 'params must be an object' })
    return
  }
  for (const [key, param] of Object.entries(params)) {
    if (typeof param !== 'string' && (typeof param !== 'number' || !Number.isFinite(param))) {
      errors.push({
        path: `${path}.params.${key}`,
        message: 'Translation parameters must be strings or finite numbers',
      })
    }
  }
}

function validatePropValue(
  value: unknown,
  path: string,
  errors: ValidationError[],
  depth = 0,
): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      errors.push({ path, message: 'Prop values must be finite numbers' })
    }
    return
  }
  if (depth > MAX_DEPTH) {
    errors.push({ path, message: `Prop value exceeds maximum depth ${MAX_DEPTH}` })
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => validatePropValue(item, `${path}[${index}]`, errors, depth + 1))
    return
  }
  if (!isObject(value)) {
    errors.push({ path, message: 'Prop values must be JSON values or TranslationRefs' })
    return
  }
  if ('$t' in value) {
    validateTranslationRef(value, path, errors)
    return
  }
  for (const [key, item] of Object.entries(value)) {
    validatePropValue(item, `${path}.${key}`, errors, depth + 1)
  }
}

function validateNode(
  node: unknown,
  path: string,
  errors: ValidationError[],
  state: StateInfo,
  extra: ReadonlySet<string>,
  budget: { nodes: number },
  depth = 0,
): void {
  if (depth > MAX_DEPTH) {
    errors.push({ path, message: `Component nesting exceeds maximum depth ${MAX_DEPTH}` })
    return
  }
  budget.nodes++
  if (budget.nodes > MAX_NODES) {
    if (budget.nodes === MAX_NODES + 1) {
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
  const knownComponent =
    validComponent && (componentNames.has(componentName) || extra.has(componentName))
  if (validComponent && !knownComponent) {
    const suggestion = closestName(componentName, [...componentNames, ...extra])
    const hint = suggestion ? ` Did you mean "${suggestion}"?` : ''
    errors.push({
      path: `${path}.component`,
      message: `Unknown component "${componentName}".${hint}`,
    })
  }

  const rawProps = n['props']
  const nodeProps = isObject(rawProps) ? rawProps : undefined
  if (rawProps !== undefined && !nodeProps) {
    errors.push({ path: `${path}.props`, message: 'props must be an object' })
  }
  if (nodeProps) {
    for (const [key, value] of Object.entries(nodeProps)) {
      const propPath = `${path}.props.${key}`
      if (key === '__proto__') {
        errors.push({ path: propPath, message: 'Prop name "__proto__" is not allowed' })
        continue
      }
      validatePropValue(value, propPath, errors)
      checkUrls(value, key, propPath, errors)
    }
  }

  const rawBind = n['bind']
  const nodeBind = isObject(rawBind) ? rawBind : {}
  if (rawBind !== undefined && !isObject(rawBind)) {
    errors.push({ path: `${path}.bind`, message: 'bind must be an object of string references' })
  }
  for (const [key, value] of Object.entries(nodeBind)) {
    if (key === '__proto__') {
      errors.push({ path: `${path}.bind.${key}`, message: 'Bind name "__proto__" is not allowed' })
      continue
    }
    if (typeof value !== 'string' || (!DATA_REF_RE.test(value) && !STATE_REF_RE.test(value))) {
      errors.push({
        path: `${path}.bind.${key}`,
        message: `bind values must start with "$data." or "$state." — got "${value}"`,
      })
    } else if (STATE_REF_RE.test(value)) {
      const stateKey = value.slice('$state.'.length)
      if (!state.keys.has(stateKey)) {
        const hint = suggestKey(stateKey, state.keys)
        errors.push({
          path: `${path}.bind.${key}`,
          message: `Unknown state key "${stateKey}" — declare it in the top-level "state" object.${hint}`,
        })
      }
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
    if (key === '__proto__') {
      errors.push({
        path: `${path}.events.${key}`,
        message: 'Event name "__proto__" is not allowed',
      })
      continue
    }
    const isStateWriter =
      typeof value === 'string' && (STATE_SET_RE.test(value) || STATE_TOGGLE_RE.test(value))
    if (typeof value !== 'string' || (!ACTION_REF_RE.test(value) && !isStateWriter)) {
      errors.push({
        path: `${path}.events.${key}`,
        message: `events values must start with "$actions.", "$state.set." or "$state.toggle." — got "${value}"`,
      })
    } else if (isStateWriter) {
      const isToggle = STATE_TOGGLE_RE.test(value)
      const stateKey = value.slice(isToggle ? '$state.toggle.'.length : '$state.set.'.length)
      if (!state.keys.has(stateKey)) {
        const hint = suggestKey(stateKey, state.keys)
        errors.push({
          path: `${path}.events.${key}`,
          message: `Unknown state key "${stateKey}" — declare it in the top-level "state" object.${hint}`,
        })
      } else if (isToggle && !state.booleans.has(stateKey)) {
        errors.push({
          path: `${path}.events.${key}`,
          message: `"$state.toggle.${stateKey}" requires a boolean initial value in "state".`,
        })
      }
    }
  }

  const schema =
    knownComponent && !extra.has(componentName) ? propSchemas[componentName] : undefined
  if (schema && nodeProps) {
    const skip = new Set([...Object.keys(nodeBind), ...Object.keys(nodeEvents)])
    validateProps(nodeProps, schema, skip, componentName, path, errors)
  }

  const children = n['children']
  if (Array.isArray(children)) {
    children.forEach((child, index) =>
      validateNode(child, `${path}.children[${index}]`, errors, state, extra, budget, depth + 1),
    )
  } else if (isObject(children)) {
    if ('$t' in children) validateTranslationRef(children, `${path}.children`, errors)
    else {
      errors.push({
        path: `${path}.children`,
        message: 'children must be a string, TranslationRef, or an array of component nodes',
      })
    }
  } else if (children !== undefined && typeof children !== 'string') {
    errors.push({
      path: `${path}.children`,
      message: 'children must be a string, TranslationRef, or an array of component nodes',
    })
  }
}

/** " Did you mean …?" hint for an unknown state key, or empty string. */
function suggestKey(key: string, keys: Set<string>): string {
  const suggestion = closestName(key, [...keys])
  return suggestion ? ` Did you mean "${suggestion}"?` : ''
}

/** Options for {@link validateView}. */
export interface ValidateViewOptions {
  /**
   * Component names the view may use beyond the built-in set: the keys of the `components` a
   * host passes to `<CascivoView>`. Their props are not checked against a schema.
   */
  components?: Iterable<string>
}

export function validateView(
  config: unknown,
  options?: ValidateViewOptions,
): { valid: boolean; errors: ValidationError[] } {
  const errors: ValidationError[] = []
  const extra: ReadonlySet<string> = new Set(options?.components ?? [])

  if (!isObject(config)) {
    return { valid: false, errors: [{ path: '', message: 'Config must be an object' }] }
  }

  if (config['version'] !== undefined && config['version'] !== 1) {
    errors.push({ path: 'version', message: 'version must be 1' })
  }
  if (config['$schema'] !== undefined && typeof config['$schema'] !== 'string') {
    errors.push({ path: '$schema', message: '$schema must be a string' })
  }

  const state: StateInfo = { keys: new Set(), booleans: new Set() }
  const rawState = config['state']
  if (rawState !== undefined) {
    if (!isObject(rawState)) {
      errors.push({ path: 'state', message: 'state must be an object of primitive values' })
    } else {
      for (const [key, value] of Object.entries(rawState)) {
        const t = primitiveOf(value)
        if (t === 'object' || (typeof value === 'number' && !Number.isFinite(value))) {
          errors.push({
            path: `state.${key}`,
            message: 'state values must be strings, finite numbers, booleans, or null.',
          })
          continue
        }
        state.keys.add(key)
        if (t === 'boolean') state.booleans.add(key)
      }
    }
  }

  const view = config['view']
  if (!isObject(view)) {
    errors.push({ path: 'view', message: 'view must be an object' })
    return { valid: false, errors }
  }

  const regions = view['regions']
  if (!isObject(regions)) {
    errors.push({ path: 'view.regions', message: 'view.regions must be an object' })
    return { valid: false, errors }
  }

  const budget = { nodes: 0 }
  for (const [regionName, nodes] of Object.entries(regions)) {
    if (!Array.isArray(nodes)) {
      errors.push({
        path: `view.regions.${regionName}`,
        message: `Region "${regionName}" must be an array of component nodes`,
      })
      continue
    }
    nodes.forEach((node, index) =>
      validateNode(node, `view.regions.${regionName}[${index}]`, errors, state, extra, budget),
    )
  }

  return { valid: errors.length === 0, errors }
}

export class ViewConfigError extends Error {
  readonly errors: ValidationError[]

  constructor(errors: ValidationError[]) {
    super(
      `Invalid ViewConfig\n${errors.map((error) => `${error.path}: ${error.message}`).join('\n')}`,
    )
    this.name = 'ViewConfigError'
    this.errors = errors
  }
}

export function parseViewConfig(config: unknown, options?: ValidateViewOptions): ViewConfig {
  const result = validateView(config, options)
  if (!result.valid) throw new ViewConfigError(result.errors)
  return config as ViewConfig
}
