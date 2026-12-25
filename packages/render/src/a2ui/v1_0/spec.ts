import { a2uiComponents } from '../../a2ui-catalog-data'
import { checkUrls, isSafeUrl } from '../../prop-check'
import type { ValidationError } from '../../prop-check'
import { basicCatalogSpec, basicTable } from '../basic-spec'
import {
  cascivoCatalogSpec,
  checkDynBool,
  checkDynString,
  isBinding,
  isFunctionCall,
} from '../catalog-spec'
import type { A2uiCatalogSpec, A2uiFunctionSpec, A2uiIssue } from '../catalog-spec'
import { BASIC_FUNCTIONS, isSafeRegexPattern } from '../functions'
import { isRecord } from '../messages'
import type { A2uiComponent } from '../messages'

export const A2UI_V1_VERSION = '1.0'
export const A2UI_V1_BASIC_CATALOG_ID =
  'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'
export const A2UI_V1_CATALOG_ID = 'https://cascivo.com/a2ui/v1_0/catalog.json'
export const A2UI_V1_MIME_TYPE = 'application/a2ui+json'

const hasOwn = (value: object, key: string): boolean => Object.hasOwn(value, key)
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const string = (value: unknown): value is string => typeof value === 'string'

type Validator = NonNullable<A2uiFunctionSpec['validateArgs']>

const required =
  (...names: readonly string[]): Validator =>
  (args) => {
    const name = names.find((candidate) => !hasOwn(args, candidate))
    return name === undefined ? undefined : `Missing required function argument "${name}".`
  }

const all =
  (...validators: readonly Validator[]): Validator =>
  (args) => {
    for (const validate of validators) {
      const issue = validate(args)
      if (issue !== undefined) return issue
    }
    return undefined
  }

const typed =
  (name: string, predicate: (value: unknown) => boolean, expected: string): Validator =>
  (args) =>
    hasOwn(args, name) && !predicate(args[name])
      ? `Function argument "${name}" must be ${expected}.`
      : undefined

const optionalNumber = (name: string, integer = false): Validator =>
  typed(
    name,
    (value) => finite(value) && (!integer || (Number.isInteger(value) && value >= 0)),
    integer ? 'a non-negative integer' : 'a finite number',
  )

const safeV1Regex = (pattern: string): boolean =>
  isSafeRegexPattern(pattern) && !/\(\?<[=!]|\(\?<[^>]+>|\(\?[=!]|\\[pP]\{/.test(pattern)

export const basicV1Functions: Readonly<Record<string, A2uiFunctionSpec>> = {
  required: {
    returnType: 'validationResult',
    validateArgs: required('value'),
  },
  regex: {
    returnType: 'validationResult',
    argTypes: { value: 'string' },
    validateArgs: all(
      required('value', 'pattern'),
      typed('value', string, 'a string'),
      typed('pattern', string, 'a string'),
      (args) =>
        typeof args['pattern'] === 'string' && !safeV1Regex(args['pattern'])
          ? 'Regex pattern is unsafe or outside the A2UI v1.0 dialect.'
          : undefined,
    ),
  },
  length: {
    returnType: 'validationResult',
    validateArgs: all(
      required('value'),
      typed('value', (value) => string(value) || Array.isArray(value), 'a string or an array'),
      optionalNumber('min', true),
      optionalNumber('max', true),
    ),
  },
  numeric: {
    returnType: 'validationResult',
    argTypes: { value: 'number', min: 'number', max: 'number' },
    validateArgs: all(
      required('value'),
      typed('value', finite, 'a finite number'),
      optionalNumber('min'),
      optionalNumber('max'),
    ),
  },
  email: {
    returnType: 'validationResult',
    argTypes: { value: 'string' },
    validateArgs: all(required('value'), typed('value', string, 'a string')),
  },
  formatString: {
    returnType: 'string',
    argTypes: { value: 'string' },
    validateArgs: all(required('value'), typed('value', string, 'a string')),
  },
  formatNumber: {
    returnType: 'string',
    argTypes: { value: 'number', decimals: 'number', grouping: 'boolean' },
    validateArgs: all(
      required('value'),
      typed('value', finite, 'a finite number'),
      optionalNumber('decimals'),
      typed('grouping', (value) => typeof value === 'boolean', 'a boolean'),
    ),
  },
  formatCurrency: {
    returnType: 'string',
    argTypes: {
      value: 'number',
      currency: 'string',
      decimals: 'number',
      grouping: 'boolean',
    },
    validateArgs: all(
      required('value', 'currency'),
      typed('value', finite, 'a finite number'),
      typed('currency', string, 'a string'),
      optionalNumber('decimals'),
      typed('grouping', (value) => typeof value === 'boolean', 'a boolean'),
    ),
  },
  formatDate: {
    returnType: 'string',
    argTypes: { format: 'string' },
    validateArgs: all(required('value', 'format'), typed('format', string, 'a string')),
  },
  pluralize: {
    returnType: 'string',
    argTypes: {
      value: 'number',
      zero: 'string',
      one: 'string',
      two: 'string',
      few: 'string',
      many: 'string',
      other: 'string',
    },
    validateArgs: all(
      required('value', 'other'),
      typed('value', finite, 'a finite number'),
      typed('other', string, 'a string'),
      ...['zero', 'one', 'two', 'few', 'many'].map((name) => typed(name, string, 'a string')),
    ),
  },
  openUrl: {
    returnType: 'void',
    requiresUserActivation: true,
    argTypes: { url: 'string' },
    validateArgs: all(
      required('url'),
      typed('url', (value) => string(value) && isSafeUrl(value), 'a safe URL string'),
    ),
  },
  and: {
    returnType: 'boolean',
    argTypes: { values: 'booleanList' },
    validateArgs: all(
      required('values'),
      typed(
        'values',
        (value) =>
          Array.isArray(value) &&
          value.length >= 2 &&
          value.every((item) => typeof item === 'boolean'),
        'an array of at least two booleans',
      ),
    ),
  },
  or: {
    returnType: 'boolean',
    argTypes: { values: 'booleanList' },
    validateArgs: all(
      required('values'),
      typed(
        'values',
        (value) =>
          Array.isArray(value) &&
          value.length >= 2 &&
          value.every((item) => typeof item === 'boolean'),
        'an array of at least two booleans',
      ),
    ),
  },
  not: {
    returnType: 'boolean',
    argTypes: { value: 'boolean' },
    validateArgs: all(
      required('value'),
      typed('value', (value) => typeof value === 'boolean', 'a boolean'),
    ),
  },
}

function commonIssues(c: A2uiComponent): A2uiIssue[] {
  const issues: A2uiIssue[] = []
  const accessibility = c.accessibility
  if (accessibility !== undefined) {
    for (const [key, value] of Object.entries(accessibility)) {
      if (key === 'label' || key === 'description') {
        const reason = checkDynString(value)
        if (reason !== undefined)
          issues.push({ prop: key, message: `Invalid accessibility ${key}.` })
      } else if (key === 'live') {
        if (value !== 'off' && value !== 'polite' && value !== 'assertive') {
          issues.push({ prop: key, message: 'Invalid accessibility live value.' })
        }
      } else if (key === 'hidden') {
        if (checkDynBool(value) !== undefined) {
          issues.push({ prop: key, message: 'Invalid accessibility hidden value.' })
        }
      } else {
        issues.push({ prop: key, message: `Unknown accessibility property "${key}".` })
      }
    }
  }
  if (c.checks !== undefined) {
    for (const rule of c.checks) {
      if (
        !isRecord(rule) ||
        (!isBinding(rule['condition']) && !isFunctionCall(rule['condition'])) ||
        (hasOwn(rule, 'message') && !string(rule['message'])) ||
        Object.keys(rule).some((key) => key !== 'condition' && key !== 'message')
      ) {
        issues.push({
          prop: 'checks',
          message: 'Each check needs a condition binding or call and an optional string message.',
        })
      }
    }
  }
  return issues
}

function legacyComponent(c: A2uiComponent, actionProps: readonly string[]): A2uiComponent {
  const props: Record<string, unknown> = { ...c.props }
  if (c.accessibility !== undefined) {
    const accessibility = { ...c.accessibility }
    delete accessibility['live']
    delete accessibility['hidden']
    props['accessibility'] = accessibility
  }
  if (c.checks !== undefined) {
    props['checks'] = c.checks.map((rule) =>
      isRecord(rule) && !hasOwn(rule, 'message') ? { ...rule, message: '' } : rule,
    )
  }
  for (const name of actionProps) {
    const value = props[name]
    if (!isRecord(value)) continue
    const action = { ...value }
    if (isRecord(action['event'])) {
      const event = { ...action['event'] }
      delete event['userMessage']
      action['event'] = event
    }
    delete action['metadata']
    props[name] = action
  }
  return { ...c, props }
}

function actionIssues(c: A2uiComponent, actionProps: readonly string[]): A2uiIssue[] {
  const issues: A2uiIssue[] = []
  for (const name of actionProps) {
    const action = c.props[name]
    if (!isRecord(action) || !isRecord(action['event'])) continue
    const userMessage = action['event']['userMessage']
    if (userMessage !== undefined && checkDynString(userMessage) !== undefined) {
      issues.push({ prop: name, message: 'Action userMessage must be a dynamic string.' })
    }
    if (action['metadata'] !== undefined && !isRecord(action['metadata'])) {
      issues.push({ prop: name, message: 'Action metadata must be an object.' })
    }
  }
  return issues
}

const basicChildProps: Record<string, Readonly<Record<string, 'one' | 'many'>>> = {}
const basicActionProps: Record<string, readonly string[]> = {}
for (const [name, row] of Object.entries(basicTable)) {
  const children: Record<string, 'one' | 'many'> = {}
  const actions: string[] = []
  for (const [prop, kind] of Object.entries(row.props)) {
    if (kind === 'componentId') children[prop] = 'one'
    if (kind === 'childList') children[prop] = 'many'
    if (kind === 'action') actions.push(prop)
  }
  basicChildProps[name] = children
  basicActionProps[name] = actions
}

export const basicV1CatalogSpec: A2uiCatalogSpec = {
  id: A2UI_V1_BASIC_CATALOG_ID,
  childProps: basicChildProps,
  actionProps: basicActionProps,
  protocolVersion: '1.0',
  functions: basicV1Functions,
  localFunctions: BASIC_FUNCTIONS,
  has: (component) => basicCatalogSpec.has(component),
  validate(c) {
    const row = hasOwn(basicTable, c.component) ? basicTable[c.component] : undefined
    const actionProps =
      row === undefined
        ? []
        : Object.entries(row.props)
            .filter(([, kind]) => kind === 'action')
            .map(([name]) => name)
    const legacy = legacyComponent(c, actionProps)
    const props = { ...legacy.props }
    const issues = [...commonIssues(c), ...actionIssues(c, actionProps)]

    if (
      c.component === 'Text' &&
      props['variant'] !== undefined &&
      props['variant'] !== 'caption' &&
      props['variant'] !== 'body'
    ) {
      issues.push({
        prop: 'variant',
        message: 'A2UI v1.0 Text variant is caption or body; use Markdown headings.',
      })
    }
    if (c.component === 'TextField') {
      if (!hasOwn(props, 'value'))
        issues.push({ prop: 'value', message: 'Missing required property "value".' })
      if (hasOwn(props, 'validationRegexp')) {
        issues.push({
          prop: 'validationRegexp',
          message: 'Use @checks with the regex function in A2UI v1.0.',
        })
      }
      if (hasOwn(props, 'placeholder')) {
        const reason = checkDynString(props['placeholder'])
        if (reason !== undefined)
          issues.push({ prop: 'placeholder', message: 'Invalid placeholder.' })
        delete props['placeholder']
      }
    }
    if (c.component === 'Slider' && hasOwn(props, 'steps')) {
      const steps = props['steps']
      if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 1) {
        issues.push({ prop: 'steps', message: 'Slider steps must be an integer of at least 1.' })
      }
      delete props['steps']
    }
    if (c.component === 'Video' && hasOwn(props, 'posterUrl')) {
      const poster = props['posterUrl']
      if (checkDynString(poster) !== undefined) {
        issues.push({ prop: 'posterUrl', message: 'Invalid posterUrl.' })
      } else if (typeof poster === 'string') {
        const errors: ValidationError[] = []
        checkUrls(poster, 'posterUrl', 'posterUrl', errors)
        for (const error of errors) issues.push({ prop: 'posterUrl', message: error.message })
      }
      delete props['posterUrl']
    }
    return [...basicCatalogSpec.validate({ ...legacy, props }), ...issues]
  },
}

const cascivoChildProps = Object.fromEntries(
  Object.entries(a2uiComponents).map(([name, info]) => [
    name,
    Object.fromEntries(
      Object.entries(info.slots).map(([prop, slot]) => [
        prop,
        slot.text === true ? 'many' : slot.arity,
      ]),
    ),
  ]),
)

const cascivoActionProps = Object.fromEntries(
  Object.entries(a2uiComponents).map(([name, info]) => [name, info.events]),
)

export const cascivoV1CatalogSpec: A2uiCatalogSpec = {
  id: A2UI_V1_CATALOG_ID,
  childProps: cascivoChildProps,
  actionProps: cascivoActionProps,
  protocolVersion: '1.0',
  functions: basicV1Functions,
  localFunctions: BASIC_FUNCTIONS,
  has: (component) => cascivoCatalogSpec.has(component),
  validate(c) {
    const info = hasOwn(a2uiComponents, c.component) ? a2uiComponents[c.component] : undefined
    const actionProps = info?.events ?? []
    return [
      ...cascivoCatalogSpec.validate(legacyComponent(c, actionProps)),
      ...commonIssues(c),
      ...actionIssues(c, actionProps),
    ]
  },
}
