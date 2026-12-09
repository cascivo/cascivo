// Runtime guards for the JSON the docs pages fetch from /public. A fetched body is
// untrusted (`as` on it is not validation, CLAUDE.md "Security"), so each page binds
// `res.json()` as `unknown` and narrows it once here. Each guard checks every
// required field of its type, plus optional fields when present, so a malformed
// payload fails loudly at the boundary instead of crashing a render.

export type Guard<T> = (v: unknown) => v is T

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function isString(v: unknown): v is string {
  return typeof v === 'string'
}

export function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

export function isBoolean(v: unknown): v is boolean {
  return typeof v === 'boolean'
}

export function isArrayOf<T>(v: unknown, guard: Guard<T>): v is T[] {
  return Array.isArray(v) && v.every((item) => guard(item))
}

export function isRecordOf<T>(v: unknown, guard: Guard<T>): v is Record<string, T> {
  return isRecord(v) && Object.values(v).every((item) => guard(item))
}

/** Absent (JSON has no `undefined`, so a missing key reads as undefined) or valid. */
export function isOptional<T>(v: unknown, guard: Guard<T>): v is T | undefined {
  return v === undefined || guard(v)
}

export function isOneOf<const T extends readonly string[]>(values: T): Guard<T[number]> {
  return (v: unknown): v is T[number] => typeof v === 'string' && values.some((x) => x === v)
}

export function parseWith<T>(raw: unknown, guard: Guard<T>, name: string): T {
  if (!guard(raw)) throw new Error(`${name}: unexpected shape`)
  return raw
}

const isStringArray = (v: unknown): v is string[] => isArrayOf(v, isString)

// ---------------------------------------------------------------------------
// /breaking-changes.json (ChangelogPage)
// ---------------------------------------------------------------------------

export interface Release {
  version: string
  level: 'major' | 'minor'
  notes: string[]
}

export interface PackageChanges {
  name: string
  version: string
  releases: Release[]
}

export interface BreakingChanges {
  generatedAt: string
  description: string
  packages: PackageChanges[]
}

const isReleaseLevel = isOneOf(['major', 'minor'] as const)

function isRelease(v: unknown): v is Release {
  return isRecord(v) && isString(v.version) && isReleaseLevel(v.level) && isStringArray(v.notes)
}

function isPackageChanges(v: unknown): v is PackageChanges {
  return isRecord(v) && isString(v.name) && isString(v.version) && isArrayOf(v.releases, isRelease)
}

export function isBreakingChanges(v: unknown): v is BreakingChanges {
  return (
    isRecord(v) &&
    isString(v.generatedAt) &&
    isString(v.description) &&
    isArrayOf(v.packages, isPackageChanges)
  )
}

// ---------------------------------------------------------------------------
// /r/registries.json (DirectoryPage)
// ---------------------------------------------------------------------------

export interface RegistryEntry {
  namespace: string
  name: string
  description: string
  homepage?: string
  registryUrl?: string
  tags?: string[]
  verified?: boolean
}

export interface RegistriesJson {
  schemaVersion: number
  registries: RegistryEntry[]
}

function isRegistryEntry(v: unknown): v is RegistryEntry {
  return (
    isRecord(v) &&
    isString(v.namespace) &&
    isString(v.name) &&
    isString(v.description) &&
    isOptional(v.homepage, isString) &&
    isOptional(v.registryUrl, isString) &&
    isOptional(v.tags, isStringArray) &&
    isOptional(v.verified, isBoolean)
  )
}

export function isRegistriesJson(v: unknown): v is RegistriesJson {
  return isRecord(v) && isNumber(v.schemaVersion) && isArrayOf(v.registries, isRegistryEntry)
}

// ---------------------------------------------------------------------------
// /icons.catalog.json (IconsPage)
// ---------------------------------------------------------------------------

export interface IconEntry {
  name: string
  pascalName: string
  category: string
  tags: string[]
  keywords: string[]
  svg: string
}

export interface IconsCatalog {
  count: number
  icons: IconEntry[]
}

function isIconEntry(v: unknown): v is IconEntry {
  return (
    isRecord(v) &&
    isString(v.name) &&
    isString(v.pascalName) &&
    isString(v.category) &&
    isStringArray(v.tags) &&
    isStringArray(v.keywords) &&
    isString(v.svg)
  )
}

export function isIconsCatalog(v: unknown): v is IconsCatalog {
  return isRecord(v) && isNumber(v.count) && isArrayOf(v.icons, isIconEntry)
}

// ---------------------------------------------------------------------------
// /marketplace.json (MarketplacePage)
// ---------------------------------------------------------------------------

export interface TemplateScreenshot {
  light: string
  dark?: string
  alt: string
}

export interface MarketplaceTemplate {
  name: string
  namespace: string
  description: string
  category: string
  framework: string
  tags: string[]
  components: string[]
  screenshots: TemplateScreenshot[]
  demoUrl?: string
  version: string
  license: string
  verified: boolean
  homepage?: string
  installSpec: string
  stars?: number
}

export interface MarketplaceCatalog {
  generatedAt: string
  templates: MarketplaceTemplate[]
  facets: { categories: string[]; frameworks: string[]; tags: string[] }
}

function isTemplateScreenshot(v: unknown): v is TemplateScreenshot {
  return isRecord(v) && isString(v.light) && isOptional(v.dark, isString) && isString(v.alt)
}

function isMarketplaceTemplate(v: unknown): v is MarketplaceTemplate {
  return (
    isRecord(v) &&
    isString(v.name) &&
    isString(v.namespace) &&
    isString(v.description) &&
    isString(v.category) &&
    isString(v.framework) &&
    isStringArray(v.tags) &&
    isStringArray(v.components) &&
    isArrayOf(v.screenshots, isTemplateScreenshot) &&
    isOptional(v.demoUrl, isString) &&
    isString(v.version) &&
    isString(v.license) &&
    isBoolean(v.verified) &&
    isOptional(v.homepage, isString) &&
    isString(v.installSpec) &&
    isOptional(v.stars, isNumber)
  )
}

export function isMarketplaceCatalog(v: unknown): v is MarketplaceCatalog {
  return (
    isRecord(v) &&
    isString(v.generatedAt) &&
    isArrayOf(v.templates, isMarketplaceTemplate) &&
    isRecord(v.facets) &&
    isStringArray(v.facets.categories) &&
    isStringArray(v.facets.frameworks) &&
    isStringArray(v.facets.tags)
  )
}

// ---------------------------------------------------------------------------
// /parity.json (ParityPage)
// ---------------------------------------------------------------------------

export interface ParityRow {
  competitor: string
  status: 'covered' | 'partial' | 'gap' | 'by-convention' | 'deferred'
  cascivo: string
  note: string
}

export interface CompetitorReport {
  total: number
  covered: number
  partial: number
  gap: number
  byConvention: number
  deferred: number
  rows: ParityRow[]
}

export interface ParityReport {
  generatedAt: string
  competitors: Record<string, CompetitorReport>
}

const isParityStatus = isOneOf(['covered', 'partial', 'gap', 'by-convention', 'deferred'] as const)

function isParityRow(v: unknown): v is ParityRow {
  return (
    isRecord(v) &&
    isString(v.competitor) &&
    isParityStatus(v.status) &&
    isString(v.cascivo) &&
    isString(v.note)
  )
}

function isCompetitorReport(v: unknown): v is CompetitorReport {
  return (
    isRecord(v) &&
    isNumber(v.total) &&
    isNumber(v.covered) &&
    isNumber(v.partial) &&
    isNumber(v.gap) &&
    isNumber(v.byConvention) &&
    isNumber(v.deferred) &&
    isArrayOf(v.rows, isParityRow)
  )
}

export function isParityReport(v: unknown): v is ParityReport {
  return isRecord(v) && isString(v.generatedAt) && isRecordOf(v.competitors, isCompetitorReport)
}

// ---------------------------------------------------------------------------
// /simplicity.json (PlatformPage)
// ---------------------------------------------------------------------------

export interface Receipt {
  name: string
  label: string
  primitive: string
  loc: number
  files: number
  deps: number
}

export interface Simplicity {
  components: Receipt[]
}

function isReceipt(v: unknown): v is Receipt {
  return (
    isRecord(v) &&
    isString(v.name) &&
    isString(v.label) &&
    isString(v.primitive) &&
    isNumber(v.loc) &&
    isNumber(v.files) &&
    isNumber(v.deps)
  )
}

export function isSimplicity(v: unknown): v is Simplicity {
  return isRecord(v) && isArrayOf(v.components, isReceipt)
}

// ---------------------------------------------------------------------------
// /tokens.catalog.json (TokensPage, ContextExplorerPage)
// ---------------------------------------------------------------------------

export interface CatalogToken {
  name: string
  value: string
  layer: 'primitive' | 'semantic' | 'component'
  group: string
  resolvedDefault: string | null
  resolvesPerTheme: boolean
}

export interface TokensCatalog {
  generatedAt: string
  count: number
  tokens: CatalogToken[]
}

const isTokenLayer = isOneOf(['primitive', 'semantic', 'component'] as const)

function isCatalogToken(v: unknown): v is CatalogToken {
  return (
    isRecord(v) &&
    isString(v.name) &&
    isString(v.value) &&
    isTokenLayer(v.layer) &&
    isString(v.group) &&
    (v.resolvedDefault === null || isString(v.resolvedDefault)) &&
    isBoolean(v.resolvesPerTheme)
  )
}

export function isTokensCatalog(v: unknown): v is TokensCatalog {
  return (
    isRecord(v) &&
    isString(v.generatedAt) &&
    isNumber(v.count) &&
    isArrayOf(v.tokens, isCatalogToken)
  )
}

// ---------------------------------------------------------------------------
// /context.json, /boundaries.json, /specs.json, /r/registry.json
// (ContextExplorerPage; subsets of the generated JSON it renders)
// ---------------------------------------------------------------------------

export interface AntiPattern {
  bad: string
  /** Absent in the real context.json for anti-patterns with no single replacement. */
  good?: string
  why: string
}

export interface RelatedEdge {
  name: string
  relationship: string
  reason: string
}

export interface FlexibilityEntry {
  area: string
  level: 'strict' | 'flexible'
  note: string
}

export interface Intent {
  whenToUse?: string[]
  whenNotToUse?: string[]
  antiPatterns?: AntiPattern[]
  related?: RelatedEdge[]
  a11yRationale?: string
  flexibility?: FlexibilityEntry[]
  content?: { tone?: string; notes?: string }
}

export interface ContextComponent {
  name: string
  category: string
  description: string
  intent?: Intent
}

export interface ContextFile {
  components: ContextComponent[]
}

export interface BoundaryEntry {
  area: string
  note: string
}

export interface BoundariesFile {
  global: { strict: BoundaryEntry[]; flexible: BoundaryEntry[] }
  perComponent: Record<string, FlexibilityEntry[]>
}

export interface SpecEntry {
  id: string
  title: string
  summary?: string
}

export interface SpecsFile {
  specs: SpecEntry[]
}

export interface RegistryProp {
  name: string
  type?: string
  required?: boolean
}

export interface RegistryItem {
  meta?: { name: string; props?: RegistryProp[] }
}

export interface RegistryV2 {
  items: RegistryItem[]
}

function isAntiPattern(v: unknown): v is AntiPattern {
  return isRecord(v) && isString(v.bad) && isOptional(v.good, isString) && isString(v.why)
}

function isRelatedEdge(v: unknown): v is RelatedEdge {
  return isRecord(v) && isString(v.name) && isString(v.relationship) && isString(v.reason)
}

const isFlexibilityLevel = isOneOf(['strict', 'flexible'] as const)

function isFlexibilityEntry(v: unknown): v is FlexibilityEntry {
  return isRecord(v) && isString(v.area) && isFlexibilityLevel(v.level) && isString(v.note)
}

function isIntentContent(v: unknown): v is NonNullable<Intent['content']> {
  return isRecord(v) && isOptional(v.tone, isString) && isOptional(v.notes, isString)
}

function isIntent(v: unknown): v is Intent {
  return (
    isRecord(v) &&
    isOptional(v.whenToUse, isStringArray) &&
    isOptional(v.whenNotToUse, isStringArray) &&
    isOptional(v.antiPatterns, (x): x is AntiPattern[] => isArrayOf(x, isAntiPattern)) &&
    isOptional(v.related, (x): x is RelatedEdge[] => isArrayOf(x, isRelatedEdge)) &&
    isOptional(v.a11yRationale, isString) &&
    isOptional(v.flexibility, (x): x is FlexibilityEntry[] => isArrayOf(x, isFlexibilityEntry)) &&
    isOptional(v.content, isIntentContent)
  )
}

function isContextComponent(v: unknown): v is ContextComponent {
  return (
    isRecord(v) &&
    isString(v.name) &&
    isString(v.category) &&
    isString(v.description) &&
    isOptional(v.intent, isIntent)
  )
}

export function isContextFile(v: unknown): v is ContextFile {
  return isRecord(v) && isArrayOf(v.components, isContextComponent)
}

function isBoundaryEntry(v: unknown): v is BoundaryEntry {
  return isRecord(v) && isString(v.area) && isString(v.note)
}

export function isBoundariesFile(v: unknown): v is BoundariesFile {
  return (
    isRecord(v) &&
    isRecord(v.global) &&
    isArrayOf(v.global.strict, isBoundaryEntry) &&
    isArrayOf(v.global.flexible, isBoundaryEntry) &&
    isRecordOf(v.perComponent, (x): x is FlexibilityEntry[] => isArrayOf(x, isFlexibilityEntry))
  )
}

function isSpecEntry(v: unknown): v is SpecEntry {
  return isRecord(v) && isString(v.id) && isString(v.title) && isOptional(v.summary, isString)
}

export function isSpecsFile(v: unknown): v is SpecsFile {
  return isRecord(v) && isArrayOf(v.specs, isSpecEntry)
}

function isRegistryProp(v: unknown): v is RegistryProp {
  return (
    isRecord(v) &&
    isString(v.name) &&
    isOptional(v.type, isString) &&
    isOptional(v.required, isBoolean)
  )
}

function isRegistryMeta(v: unknown): v is NonNullable<RegistryItem['meta']> {
  return (
    isRecord(v) &&
    isString(v.name) &&
    isOptional(v.props, (x): x is RegistryProp[] => isArrayOf(x, isRegistryProp))
  )
}

function isRegistryItem(v: unknown): v is RegistryItem {
  return isRecord(v) && isOptional(v.meta, isRegistryMeta)
}

export function isRegistryV2(v: unknown): v is RegistryV2 {
  return isRecord(v) && isArrayOf(v.items, isRegistryItem)
}
