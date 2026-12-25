import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import type { ErrorObject, ValidateFunction } from 'ajv'

export type A2uiVersion = '1.0' | '0.9'
export type A2uiCatalogKind = 'cascivo' | 'basic'

export interface A2uiValidationIssue {
  readonly path: string
  readonly message: string
  readonly code: string
}

export interface A2uiValidationResult {
  readonly valid: boolean
  readonly errors: readonly A2uiValidationIssue[]
}

interface CatalogEntry {
  readonly id: string
  readonly schema: Record<string, unknown>
  readonly components: Map<string, ValidateFunction>
  readonly functions: Map<string, ValidateFunction>
}

interface StoredComponent {
  readonly value: Record<string, unknown>
  readonly catalog: CatalogEntry
  readonly path: string
}

type SurfaceTree = Map<string, StoredComponent>

interface LoadedSchemas {
  readonly agentId: string
  readonly commonId: string
  readonly common: Record<string, unknown>
  readonly wire: Map<string, ValidateFunction>
  readonly catalogs: ReadonlyMap<string, CatalogEntry>
  readonly ajv: Ajv2020
}

const HERE = dirname(fileURLToPath(import.meta.url))
const MAX_INPUT_BYTES = 1_000_000
const MAX_MESSAGES = 100
const MAX_NODES = 10_000
const MAX_DEPTH = 50
const VERSION_DIR = { '1.0': 'v1_0', '0.9': 'v0_9' } as const
const AGENT_ID = {
  '1.0': 'https://a2ui.org/specification/v1_0/agent_to_renderer.json',
  '0.9': 'https://a2ui.org/specification/v0_9/server_to_client.json',
} as const
const COMMON_ID = {
  '1.0': 'https://a2ui.org/specification/v1_0/common_types.json',
  '0.9': 'https://a2ui.org/specification/v0_9/common_types.json',
} as const
const CATALOG_IDS = {
  '1.0': {
    basic: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
    cascivo: 'https://cascivo.com/a2ui/v1_0/catalog.json',
  },
  '0.9': {
    basic: 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json',
    cascivo: 'https://cascivo.com/a2ui/v0_9/catalog.json',
  },
} as const
const MESSAGE_DEFS = {
  createSurface: 'CreateSurfaceMessage',
  updateComponents: 'UpdateComponentsMessage',
  updateDataModel: 'UpdateDataModelMessage',
  deleteSurface: 'DeleteSurfaceMessage',
  callRendererFunction: 'CallRendererFunctionMessage',
  agentFunctionResponse: 'AgentFunctionResponseMessage',
} as const

const loaded = new Map<A2uiVersion, LoadedSchemas>()
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const hasOwn = (value: object, key: string): boolean => Object.hasOwn(value, key)
const pointer = (value: string): string => value.replaceAll('~', '~0').replaceAll('/', '~1')
const IDENT_START = /[\p{XID_Start}_]/u
const IDENT_CONTINUE = /[\p{XID_Continue}]/u

function templateFunctionNames(template: string): string[] {
  const names: string[] = []
  const expression = (start: number): number => {
    let index = start
    let braces = 1
    let quote = ''
    while (index < template.length) {
      const char = template[index]!
      if (quote !== '') {
        if (char === '\\') index += 2
        else {
          if (char === quote) quote = ''
          index++
        }
        continue
      }
      if (char === "'" || char === '"') {
        quote = char
        index++
        continue
      }
      if (char === '\\') {
        index += 2
        continue
      }
      if (char === '$' && template[index + 1] === '{') {
        braces++
        index += 2
        continue
      }
      if (char === '{') {
        braces++
        index++
        continue
      }
      if (char === '}') {
        braces--
        index++
        if (braces === 0) return index
        continue
      }
      const system = char === '@' && IDENT_START.test(template[index + 1] ?? '')
      if (IDENT_START.test(char) || system) {
        let end = index + (system ? 2 : 1)
        while (IDENT_CONTINUE.test(template[end] ?? '')) end++
        const name = template.slice(index, end)
        let next = end
        while (/\s/.test(template[next] ?? '')) next++
        if (template[next] === '(') names.push(name)
        index = end
        continue
      }
      index++
    }
    return index
  }
  let index = 0
  while (index < template.length) {
    if (template[index] === '\\') {
      index += 2
      continue
    }
    if (template[index] === '$' && template[index + 1] === '{') {
      index = expression(index + 2)
      continue
    }
    index++
  }
  for (const match of template.matchAll(/\$\{\s*([^\s(),{}]+)\s*\(/g)) {
    const name = match[1]
    if (name !== undefined && !names.includes(name)) names.push(name)
  }
  return names
}

function readJson(version: A2uiVersion, file: string): Record<string, unknown> {
  const directory = VERSION_DIR[version]
  const candidates =
    file === 'cascivo_catalog.json'
      ? [
          join(HERE, 'a2ui', directory, file),
          join(HERE, '..', '..', 'render', 'schema', 'a2ui', directory, 'catalog.json'),
        ]
      : [
          join(HERE, 'a2ui', directory, file),
          join(HERE, '..', '..', 'render', 'src', '__fixtures__', 'a2ui', directory, file),
        ]
  for (const path of candidates) {
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  throw new Error(
    `Missing bundled A2UI ${version} schema ${file}; run pnpm schema:generate and the MCP postbuild.`,
  )
}

function loadSchemas(version: A2uiVersion): LoadedSchemas {
  const cached = loaded.get(version)
  if (cached !== undefined) return cached
  const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false })
  const common = readJson(version, 'common_types.json')
  const agent = readJson(version, 'agent_to_renderer.json')
  const basic = readJson(version, 'basic_catalog.json')
  const cascivo = readJson(version, 'cascivo_catalog.json')
  const directory = VERSION_DIR[version]
  ajv.addSchema(common)
  ajv.addSchema(basic)
  ajv.addSchema(cascivo)
  ajv.addSchema(agent)
  for (const id of [
    `https://a2ui.org/specification/${directory}/catalogs/basic/common_types.json`,
    `https://cascivo.com/a2ui/${directory}/common_types.json`,
  ]) {
    ajv.addSchema({ ...common, $id: id })
  }
  ajv.addSchema({
    $id: `https://a2ui.org/specification/${directory}/catalog.json`,
    $defs: { anyComponent: true, anyFunction: true, theme: true },
  })

  const catalogs = new Map<string, CatalogEntry>()
  for (const schema of [basic, cascivo]) {
    const id = schema['$id']
    if (typeof id !== 'string') throw new Error('A2UI catalog is missing $id.')
    catalogs.set(id, { id, schema, components: new Map(), functions: new Map() })
  }
  const result: LoadedSchemas = {
    agentId: AGENT_ID[version],
    commonId: COMMON_ID[version],
    common,
    wire: new Map(),
    catalogs,
    ajv,
  }
  loaded.set(version, result)
  return result
}

function issue(path: string, message: string, code = 'VALIDATION_FAILED'): A2uiValidationIssue {
  return { path, message, code }
}

function errorPath(error: ErrorObject, prefix: string): string {
  let path = `${prefix}${error.instancePath}`
  const params = error.params as Record<string, unknown>
  if (error.keyword === 'required' && typeof params['missingProperty'] === 'string') {
    path += `/${pointer(params['missingProperty'])}`
  }
  if (
    error.keyword === 'additionalProperties' &&
    typeof params['additionalProperty'] === 'string'
  ) {
    path += `/${pointer(params['additionalProperty'])}`
  }
  return path
}

function validateWith(
  validate: ValidateFunction,
  value: unknown,
  prefix: string,
): A2uiValidationIssue[] {
  if (validate(value)) return []
  return (validate.errors ?? []).map((error) =>
    issue(errorPath(error, prefix), error.message ?? 'Invalid value.'),
  )
}

function wireValidator(loaded: LoadedSchemas, definition: string): ValidateFunction {
  const cached = loaded.wire.get(definition)
  if (cached !== undefined) return cached
  const validate = loaded.ajv.compile({ $ref: `${loaded.agentId}#/$defs/${definition}` })
  loaded.wire.set(definition, validate)
  return validate
}

function componentValidator(
  loaded: LoadedSchemas,
  catalog: CatalogEntry,
  name: string,
  version: A2uiVersion,
): ValidateFunction {
  const cached = catalog.components.get(name)
  if (cached !== undefined) return cached
  const catalogRef = { $ref: `${catalog.id}#/components/${name}` }
  const validate = loaded.ajv.compile(
    version === '1.0'
      ? { allOf: [{ $ref: `${loaded.agentId}#/$defs/Component` }, catalogRef] }
      : catalogRef,
  )
  catalog.components.set(name, validate)
  return validate
}

function functionValidator(
  loaded: LoadedSchemas,
  catalog: CatalogEntry,
  name: string,
): ValidateFunction {
  const cached = catalog.functions.get(name)
  if (cached !== undefined) return cached
  const validate = loaded.ajv.compile({
    allOf: [
      { $ref: `${loaded.commonId}#/$defs/FunctionCall` },
      { $ref: `${catalog.id}#/functions/${name}` },
    ],
  })
  catalog.functions.set(name, validate)
  return validate
}

function payloadIssue(input: unknown): A2uiValidationIssue | undefined {
  let serialized: string | undefined
  try {
    serialized = JSON.stringify(input)
  } catch {
    return issue('', 'A2UI input must be JSON serializable.', 'INVALID_MESSAGE')
  }
  if (serialized === undefined)
    return issue('', 'A2UI input must be a message or an array of messages.', 'INVALID_MESSAGE')
  if (new TextEncoder().encode(serialized).byteLength > MAX_INPUT_BYTES) {
    return issue('', `A2UI input exceeds ${MAX_INPUT_BYTES} bytes.`, 'LIMIT_EXCEEDED')
  }
  let nodes = 0
  const stack: { value: unknown; depth: number }[] = [{ value: input, depth: 0 }]
  while (stack.length > 0) {
    const current = stack.pop()!
    if (++nodes > MAX_NODES)
      return issue('', `A2UI input exceeds ${MAX_NODES} JSON nodes.`, 'LIMIT_EXCEEDED')
    if (current.depth > MAX_DEPTH)
      return issue('', `A2UI input exceeds depth ${MAX_DEPTH}.`, 'LIMIT_EXCEEDED')
    if (Array.isArray(current.value)) {
      for (const child of current.value) stack.push({ value: child, depth: current.depth + 1 })
    } else if (isRecord(current.value)) {
      for (const child of Object.values(current.value))
        stack.push({ value: child, depth: current.depth + 1 })
    }
  }
  return undefined
}

function messageKind(
  message: unknown,
  version: A2uiVersion,
  prefix: string,
): {
  kind?: keyof typeof MESSAGE_DEFS
  body?: Record<string, unknown>
  errors: A2uiValidationIssue[]
} {
  if (!isRecord(message))
    return { errors: [issue(prefix, 'A2UI message must be an object.', 'INVALID_MESSAGE')] }
  const expected = version === '1.0' ? '1.0' : 'v0.9'
  if (message['version'] !== expected) {
    return { errors: [issue(`${prefix}/version`, `Expected version "${expected}".`)] }
  }
  const keys = Object.keys(message)
  const kind = keys.find((key) => key !== 'version')
  if (keys.length !== 2 || kind === undefined || !hasOwn(MESSAGE_DEFS, kind)) {
    return {
      errors: [issue(prefix, 'Expected version and exactly one supported A2UI message key.')],
    }
  }
  const body = message[kind]
  if (!isRecord(body))
    return { errors: [issue(`${prefix}/${kind}`, `"${kind}" must be an object.`)] }
  return { kind: kind as keyof typeof MESSAGE_DEFS, body, errors: [] }
}

function catalogFor(
  loaded: LoadedSchemas,
  catalogId: string | undefined,
  path: string,
): { catalog?: CatalogEntry; error?: A2uiValidationIssue } {
  if (catalogId === undefined) {
    return { error: issue(path, 'No explicit or surface default catalogId was provided.') }
  }
  const catalog = loaded.catalogs.get(catalogId)
  return catalog === undefined
    ? { error: issue(path, `Catalog "${catalogId}" is not supported.`, 'UNSUPPORTED_CATALOG') }
    : { catalog }
}

function validateFunctions(
  loaded: LoadedSchemas,
  value: unknown,
  defaultCatalogId: string | undefined,
  caller: 'renderer' | 'agent',
  path: string,
  version: A2uiVersion,
  errors: A2uiValidationIssue[],
): void {
  const stack: { value: unknown; path: string; defaultCatalogId: string | undefined }[] = [
    { value, path, defaultCatalogId },
  ]
  while (stack.length > 0) {
    const current = stack.pop()!
    if (Array.isArray(current.value)) {
      for (let index = current.value.length - 1; index >= 0; index--) {
        stack.push({
          value: current.value[index],
          path: `${current.path}/${index}`,
          defaultCatalogId: current.defaultCatalogId,
        })
      }
      continue
    }
    if (!isRecord(current.value)) continue
    const directive =
      version === '1.0'
        ? typeof current.value['@call'] === 'string'
        : typeof current.value['call'] === 'string' &&
          Object.keys(current.value).every(
            (key) => key === 'call' || key === 'args' || key === 'returnType',
          )
    if (directive) {
      const name = version === '1.0' ? current.value['@call'] : current.value['call']
      const explicit = version === '1.0' ? current.value['catalogId'] : undefined
      const catalogId = typeof explicit === 'string' ? explicit : current.defaultCatalogId
      if (typeof name === 'string' && name !== '@index') {
        const resolved = catalogFor(loaded, catalogId, current.path)
        if (resolved.error !== undefined) {
          errors.push(resolved.error)
        } else if (resolved.catalog !== undefined) {
          const catalog = resolved.catalog
          const functions = catalog.schema['functions']
          const definition =
            isRecord(functions) && hasOwn(functions, name) ? functions[name] : undefined
          if (!isRecord(definition)) {
            if (caller === 'agent') {
              errors.push(
                issue(
                  current.path,
                  `Function "${name}" is not registered for agent invocation.`,
                  'INVALID_FUNCTION_CALL',
                ),
              )
            } else if (version === '0.9') {
              errors.push(issue(current.path, `Unknown function "${name}".`, 'UNKNOWN_FUNCTION'))
            }
          } else {
            errors.push(
              ...validateWith(
                functionValidator(loaded, catalog, name),
                current.value,
                current.path,
              ),
            )
            const allowed = definition['allowedCallers'] ?? 'rendererOnly'
            if (caller === 'renderer' && allowed === 'agentOnly') {
              errors.push(
                issue(
                  current.path,
                  `Function "${name}" is agentOnly and cannot be bound to renderer UI.`,
                ),
              )
            }
            if (caller === 'agent' && allowed === 'rendererOnly') {
              errors.push(
                issue(current.path, `Function "${name}" is rendererOnly.`, 'INVALID_FUNCTION_CALL'),
              )
            }
          }
        }
      }
      const args = current.value['args']
      if (
        version === '1.0' &&
        name === 'formatString' &&
        isRecord(args) &&
        typeof args['value'] === 'string'
      ) {
        const templatePath = `${current.path}/args/value`
        for (const nested of templateFunctionNames(args['value'])) {
          if (nested === '@index') continue
          if (nested.startsWith('@')) {
            errors.push(
              issue(templatePath, `Unknown system function "${nested}".`, 'VALIDATION_FAILED'),
            )
            continue
          }
          const resolved = catalogFor(loaded, catalogId, templatePath)
          if (resolved.error !== undefined) {
            errors.push(resolved.error)
            continue
          }
          if (resolved.catalog === undefined) continue
          const functions = resolved.catalog.schema['functions']
          const definition =
            isRecord(functions) && hasOwn(functions, nested) ? functions[nested] : undefined
          if (!isRecord(definition)) {
            if (caller === 'agent') {
              errors.push(
                issue(
                  templatePath,
                  `Function "${nested}" is not registered for agent invocation.`,
                  'INVALID_FUNCTION_CALL',
                ),
              )
            }
            continue
          }
          const allowed = definition['allowedCallers'] ?? 'rendererOnly'
          if (caller === 'renderer' && allowed === 'agentOnly') {
            errors.push(
              issue(
                templatePath,
                `Function "${nested}" is agentOnly and cannot be bound to renderer UI.`,
              ),
            )
          }
          if (caller === 'agent' && allowed === 'rendererOnly') {
            errors.push(
              issue(templatePath, `Function "${nested}" is rendererOnly.`, 'INVALID_FUNCTION_CALL'),
            )
          }
          if (caller === 'renderer' && definition['requiresUserActivation'] === true) {
            errors.push(
              issue(templatePath, `Function "${nested}" requires a direct trusted user action.`),
            )
          }
        }
      }
      if (args !== undefined) {
        stack.push({
          value: args,
          path: `${current.path}/args`,
          defaultCatalogId: current.defaultCatalogId,
        })
      }
      continue
    }
    for (const [key, child] of Object.entries(current.value).reverse()) {
      stack.push({
        value: child,
        path: `${current.path}/${pointer(key)}`,
        defaultCatalogId: current.defaultCatalogId,
      })
    }
  }
}

function componentDefinition(catalog: CatalogEntry, component: Record<string, unknown>) {
  const name = component['component']
  const definitions = catalog.schema['components']
  return typeof name === 'string' && isRecord(definitions) && hasOwn(definitions, name)
    ? definitions[name]
    : undefined
}

function childReferences(
  loaded: LoadedSchemas,
  stored: StoredComponent,
): { id: string; suffix: string }[] {
  const definition = componentDefinition(stored.catalog, stored.value)
  if (!isRecord(definition)) return []
  const references: { id: string; suffix: string }[] = []
  const resolve = (ref: string): Record<string, unknown> | undefined => {
    const match = /^(?:common_types\.json)?#\/(?:\$defs)\/([^/]+)$/.exec(ref)
    const name = match?.[1]
    if (name === undefined) return undefined
    const schema = ref.startsWith('common_types.json')
      ? loaded.common['$defs']
      : stored.catalog.schema['$defs']
    return isRecord(schema) && hasOwn(schema, name) && isRecord(schema[name])
      ? schema[name]
      : undefined
  }
  const walk = (schema: unknown, value: unknown, suffix: string, depth: number): void => {
    if (!isRecord(schema) || depth > MAX_DEPTH) return
    const ref = schema['$ref']
    if (typeof ref === 'string') {
      if (ref.endsWith('/Child')) {
        if (typeof value === 'string') references.push({ id: value, suffix })
        return
      }
      if (ref.endsWith('/ChildList')) {
        if (Array.isArray(value)) {
          value.forEach((child, index) => {
            if (typeof child === 'string')
              references.push({ id: child, suffix: `${suffix}/${index}` })
          })
        } else if (isRecord(value) && typeof value['componentId'] === 'string') {
          references.push({ id: value['componentId'], suffix: `${suffix}/componentId` })
        }
        return
      }
      const resolved = resolve(ref)
      if (resolved !== undefined) walk(resolved, value, suffix, depth + 1)
    }
    const allOf = schema['allOf']
    if (Array.isArray(allOf)) {
      for (const child of allOf) walk(child, value, suffix, depth + 1)
    }
    const properties = schema['properties']
    if (isRecord(properties) && isRecord(value)) {
      for (const [key, childSchema] of Object.entries(properties)) {
        if (hasOwn(value, key))
          walk(childSchema, value[key], `${suffix}/${pointer(key)}`, depth + 1)
      }
    }
    const items = schema['items']
    if (Array.isArray(value) && items !== undefined) {
      value.forEach((child, index) => walk(items, child, `${suffix}/${index}`, depth + 1))
    }
  }
  walk(definition, stored.value, '', 0)
  return references
}

export function compositionIssues(
  loaded: LoadedSchemas,
  tree: SurfaceTree,
  touched: ReadonlySet<string>,
): A2uiValidationIssue[] {
  const errors: A2uiValidationIssue[] = []
  const seen = new Set<string>()
  const add = (code: string, path: string, message: string): void => {
    const key = `${code}|${path}|${message}`
    if (seen.has(key)) return
    seen.add(key)
    errors.push(issue(path, message, code))
  }
  const allowed = (stored: StoredComponent, key: 'allowedParents' | 'allowedChildren') => {
    const definition = componentDefinition(stored.catalog, stored.value)
    const value = isRecord(definition) ? definition[key] : undefined
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string')
      : undefined
  }
  for (const parent of tree.values()) {
    const parentName = parent.value['component']
    if (parent.value['id'] === 'root' && touched.has('root')) {
      const rule = allowed(parent, 'allowedParents')
      if (rule !== undefined && !rule.includes('Surface')) {
        add(
          'UNALLOWED_PARENT',
          parent.path,
          `Component "${String(parentName)}" does not allow parent "Surface".`,
        )
      }
    }
    for (const reference of childReferences(loaded, parent)) {
      const child = tree.get(reference.id)
      if (
        child === undefined ||
        (!touched.has(parent.value['id'] as string) && !touched.has(reference.id))
      )
        continue
      const childName = child.value['component']
      const parentRule = allowed(parent, 'allowedChildren')
      if (parentRule !== undefined && !parentRule.includes(String(childName))) {
        add(
          'UNALLOWED_CHILD',
          `${parent.path}${reference.suffix}`,
          `Component "${String(parentName)}" does not allow child "${String(childName)}".`,
        )
      }
      const childRule = allowed(child, 'allowedParents')
      if (childRule !== undefined && !childRule.includes(String(parentName))) {
        add(
          'UNALLOWED_PARENT',
          child.path,
          `Component "${String(childName)}" does not allow parent "${String(parentName)}".`,
        )
      }
    }
  }
  return errors
}

function validateComponents(
  loaded: LoadedSchemas,
  components: readonly unknown[],
  defaultCatalogId: string | undefined,
  path: string,
  version: A2uiVersion,
  errors: A2uiValidationIssue[],
  tree?: SurfaceTree,
  touched?: Set<string>,
): void {
  for (const [index, component] of components.entries()) {
    const at = `${path}/${index}`
    if (!isRecord(component)) {
      errors.push(issue(at, 'Component must be an object.'))
      continue
    }
    const explicit = version === '1.0' ? component['@catalogId'] : undefined
    const catalogId = typeof explicit === 'string' ? explicit : defaultCatalogId
    const resolved = catalogFor(loaded, catalogId, at)
    if (resolved.error !== undefined) {
      errors.push(resolved.error)
      continue
    }
    if (resolved.catalog === undefined) continue
    const catalog = resolved.catalog
    const name = component['component']
    const definitions = catalog.schema['components']
    if (typeof name !== 'string' || !isRecord(definitions) || !hasOwn(definitions, name)) {
      errors.push(
        issue(`${at}/component`, `Unknown component "${String(name)}" in catalog "${catalog.id}".`),
      )
      continue
    }
    const errorCount = errors.length
    errors.push(...validateWith(componentValidator(loaded, catalog, name, version), component, at))
    validateFunctions(loaded, component, catalogId, 'renderer', at, version, errors)
    const id = component['id']
    if (
      errors.length === errorCount &&
      typeof id === 'string' &&
      tree !== undefined &&
      touched !== undefined
    ) {
      tree.set(id, { value: component, catalog, path: at })
      touched.add(id)
    }
  }
}

function validateMessage(
  loaded: LoadedSchemas,
  message: unknown,
  version: A2uiVersion,
  prefix: string,
  active: Set<string>,
  defaults: Map<string, string | undefined>,
  trees: Map<string, SurfaceTree>,
): A2uiValidationIssue[] {
  const parsed = messageKind(message, version, prefix)
  if (parsed.errors.length > 0 || parsed.kind === undefined || parsed.body === undefined)
    return parsed.errors
  const definition = MESSAGE_DEFS[parsed.kind]
  const errors = validateWith(wireValidator(loaded, definition), message, prefix)
  if (errors.length > 0) return errors
  const body = parsed.body
  const kind = parsed.kind
  if (kind === 'agentFunctionResponse') return []
  const surfaceId = body['surfaceId']
  const sid = typeof surfaceId === 'string' ? surfaceId : ''

  if (kind === 'createSurface') {
    if (active.has(sid)) {
      return [
        issue(
          `${prefix}/createSurface/surfaceId`,
          `Surface "${sid}" already exists.`,
          version === '1.0' ? 'INTEGRITY_ERROR' : 'SURFACE_EXISTS',
        ),
      ]
    }
    const catalogId = typeof body['catalogId'] === 'string' ? body['catalogId'] : undefined
    if (catalogId !== undefined) {
      const resolved = catalogFor(loaded, catalogId, `${prefix}/createSurface/catalogId`)
      if (resolved.error !== undefined) return [resolved.error]
    }
    active.add(sid)
    defaults.set(sid, catalogId)
    const tree: SurfaceTree = new Map()
    const touched = new Set<string>()
    trees.set(sid, tree)
    const components = body['components']
    if (Array.isArray(components)) {
      validateComponents(
        loaded,
        components,
        catalogId,
        `${prefix}/createSurface/components`,
        version,
        errors,
        tree,
        touched,
      )
    }
    if (version === '1.0') errors.push(...compositionIssues(loaded, tree, touched))
    return errors
  }

  if (kind === 'deleteSurface') {
    if (version === '0.9' && !active.has(sid)) {
      return [
        issue(
          `${prefix}/deleteSurface/surfaceId`,
          `Surface "${sid}" does not exist.`,
          'SURFACE_NOT_FOUND',
        ),
      ]
    }
    active.delete(sid)
    defaults.delete(sid)
    trees.delete(sid)
    return []
  }

  if (!active.has(sid)) {
    return [
      issue(
        `${prefix}/${kind}/surfaceId`,
        `Surface "${sid}" does not exist.`,
        kind === 'callRendererFunction' ? 'INVALID_FUNCTION_CALL' : 'SURFACE_NOT_FOUND',
      ),
    ]
  }
  const defaultCatalogId = defaults.get(sid)
  if (kind === 'updateDataModel') {
    const path = body['path']
    const value = body['value']
    if ((path === undefined || path === '' || path === '/') && value !== null && !isRecord(value)) {
      errors.push(
        issue(
          `${prefix}/updateDataModel/value`,
          'The data model root must be an object or null.',
          'INVALID_VALUE',
        ),
      )
    }
  }
  if (kind === 'updateComponents' && Array.isArray(body['components'])) {
    const tree = trees.get(sid) ?? new Map<string, StoredComponent>()
    const touched = new Set<string>()
    trees.set(sid, tree)
    validateComponents(
      loaded,
      body['components'],
      defaultCatalogId,
      `${prefix}/updateComponents/components`,
      version,
      errors,
      tree,
      touched,
    )
    if (version === '1.0') errors.push(...compositionIssues(loaded, tree, touched))
  }
  if (kind === 'callRendererFunction' && isRecord(body['callFunction'])) {
    validateFunctions(
      loaded,
      body['callFunction'],
      defaultCatalogId,
      'agent',
      `${prefix}/callRendererFunction/callFunction`,
      version,
      errors,
    )
  }
  return errors
}

export function validateA2ui(input: unknown, version: A2uiVersion = '1.0'): A2uiValidationResult {
  const payload = payloadIssue(input)
  if (payload !== undefined) return { valid: false, errors: [payload] }
  const messages = Array.isArray(input) ? input : [input]
  if (messages.length === 0 || messages.length > MAX_MESSAGES) {
    return {
      valid: false,
      errors: [issue('', `Expected 1 to ${MAX_MESSAGES} A2UI messages.`, 'LIMIT_EXCEEDED')],
    }
  }
  const schemas = loadSchemas(version)
  const active = new Set<string>()
  const defaults = new Map<string, string | undefined>()
  const trees = new Map<string, SurfaceTree>()
  const errors: A2uiValidationIssue[] = []
  for (const [index, message] of messages.entries()) {
    const prefix = Array.isArray(input) ? `/${index}` : ''
    errors.push(...validateMessage(schemas, message, version, prefix, active, defaults, trees))
  }
  const unique = new Map<string, A2uiValidationIssue>()
  for (const error of errors) unique.set(`${error.path}|${error.code}|${error.message}`, error)
  const ordered = [...unique.values()].sort(
    (a, b) =>
      a.path.localeCompare(b.path) ||
      a.code.localeCompare(b.code) ||
      a.message.localeCompare(b.message),
  )
  return { valid: ordered.length === 0, errors: ordered }
}

export function getA2uiCatalog(
  version: A2uiVersion = '1.0',
  kind: A2uiCatalogKind = 'cascivo',
): { version: A2uiVersion; catalogId: string; mimeType: string; catalog: Record<string, unknown> } {
  const schemas = loadSchemas(version)
  const catalogId = CATALOG_IDS[version][kind]
  const entry = schemas.catalogs.get(catalogId)
  if (entry === undefined) throw new Error(`Catalog "${catalogId}" is not bundled.`)
  return {
    version,
    catalogId,
    mimeType: version === '1.0' ? 'application/a2ui+json' : 'application/json+a2ui',
    catalog: structuredClone(entry.schema),
  }
}
