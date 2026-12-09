import { signal } from '@preact/signals-react'
import { currentLocale } from './locale'
import type { Message, MessageValue, PluralForms, TArgs } from './types'

// locale → message key → translated value
const catalogs = new Map<string, Map<string, MessageValue>>()
// Bumped on registration so signal-tracked t() output re-resolves.
const catalogVersion = signal(0)
// module-global defaults for key-based lookup (used by translateKey)
const defaults = new Map<string, MessageValue>()

// Module-scoped so this browser-facing package needs no `@types/node`. Same guard as
// `@cascivo/core`'s `isDev()` (not imported: i18n must not depend on core), spelled
// `process.env.NODE_ENV` so webpack/esbuild/Vite fold it and drop the warning text.
declare const process: { env: { NODE_ENV?: string | undefined } }

const warnedMissing = new Set<string>()

/** Dev-only, once per key: a lookup that resolves nowhere renders the raw key or ''. */
function warnMissing(key: string, detail: string): void {
  if (!(typeof process !== 'undefined' && process.env.NODE_ENV !== 'production')) return
  if (warnedMissing.has(key)) return
  warnedMissing.add(key)
  console.warn(`cascivo i18n: ${detail}`)
}

export function defineMessages<const T extends Record<string, MessageValue>>(
  namespace: string,
  messages: T,
): { [K in keyof T]: Message<T[K]> } {
  return Object.fromEntries(
    Object.entries(messages).map(([name, value]) => {
      const key = `${namespace}.${name}`
      defaults.set(key, value)
      return [name, { key, value }]
    }),
  ) as { [K in keyof T]: Message<T[K]> }
}

/** One locale's translation of every message in a `defineMessages` result. */
type CatalogDict<T extends Record<string, Message>> = {
  [K in keyof T]: T[K]['value'] extends PluralForms ? PluralForms : string
}

export function defineCatalog<T extends Record<string, Message>>(
  messages: T,
  locale: string,
  // Spelled out rather than `CatalogDict<T>`: the published declaration is the API snapshot.
  dict: { [K in keyof T]: T[K]['value'] extends PluralForms ? PluralForms : string },
): void {
  let catalog = catalogs.get(locale)
  if (!catalog) {
    catalog = new Map()
    catalogs.set(locale, catalog)
  }
  for (const [name, message] of Object.entries(messages)) {
    catalog.set(message.key, dict[name as keyof T] as MessageValue)
  }
  catalogVersion.value++
}

/**
 * `defineMessages` plus its first-party translations, in one call. Internal to the built-in
 * catalogue (`builtin.ts`): registering a namespace's translations inside the call that
 * defines it means a bundler that drops an unused namespace drops its translations with it,
 * where a separate module-scope `defineCatalog` would keep every namespace alive.
 */
export function defineBuiltin<const T extends Record<string, MessageValue>>(
  namespace: string,
  messages: T,
  translations: Record<string, CatalogDict<{ [K in keyof T]: Message<T[K]> }>>,
): { [K in keyof T]: Message<T[K]> } {
  const defined = defineMessages(namespace, messages)
  for (const [locale, dict] of Object.entries(translations)) defineCatalog(defined, locale, dict)
  return defined
}

const pluralRules = new Map<string, Intl.PluralRules>()

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

/** Key-string lookup for serialized references (JSON configs). Untyped by design. */
export function translateKey(key: string, params?: Record<string, string | number>): string {
  void catalogVersion.value // subscribe signal-tracked callers to catalog updates
  const locale = currentLocale()
  const value = catalogs.get(locale)?.get(key) ?? defaults.get(key)
  if (value === undefined) {
    warnMissing(
      key,
      `no message is defined for the key "${key}", so it renders as the raw key. ` +
        'Check the spelling, or that the module calling defineMessages() is imported.',
    )
    return key
  }
  return resolve(locale, value, params)
}

/**
 * Resolve one catalog value against a locale — the whole of `t`'s behaviour below the
 * type layer.
 *
 * `t` is generic so a message's placeholders are known at the call site; `translateKey`
 * takes a runtime string, where they cannot be. Sharing this function is what lets both
 * reach the same logic: `translateKey` used to cast `t` to `(...a: any[]) => string`,
 * which was the only `any` in the package.
 */
function resolve(
  locale: string,
  value: MessageValue,
  params: Record<string, string | number> | undefined,
): string {
  if (typeof value === 'string') return interpolate(value, params)
  let rules = pluralRules.get(locale)
  if (!rules) {
    rules = new Intl.PluralRules(locale)
    pluralRules.set(locale, rules)
  }
  const branch = value[rules.select(Number(params?.['count'] ?? 0))] ?? value.other
  return interpolate(branch, params)
}

export function t<V extends MessageValue>(message: Message<V>, ...args: TArgs<V>): string {
  void catalogVersion.value // subscribe signal-tracked callers to catalog updates
  // A version-skewed @cascivo/i18n install can lack a builtin key a newer
  // component references (message is undefined at runtime despite the type).
  // Degrade to '' rather than crash the render.
  if (message == null || typeof message.key !== 'string') {
    warnMissing(
      '\0undefined-message',
      't() received an undefined message, so it renders "". A component probably references ' +
        'a builtin key this @cascivo/i18n version lacks: align the @cascivo/* versions.',
    )
    return ''
  }
  const locale = currentLocale()
  const value = catalogs.get(locale)?.get(message.key) ?? message.value
  return resolve(locale, value, args[0])
}
