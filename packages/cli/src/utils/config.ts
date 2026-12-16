import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Canonical (and only) host for hosted cascivo artifacts (registry.json, per-item
 * r/<name>.json, marketplace.json, /llms/*, /context/*). The legacy docs.cascivo.com
 * subdomain is retired and 301s here. Keep in sync with CASCIVO_HOST in packages/mcp.
 */
export const CASCIVO_HOST = 'https://cascivo.com'

/**
 * All first-party themes shipped by @cascivo/themes (selectable via data-theme).
 * Static so `ThemeName` stays literal; `themes-list.test.ts` asserts it equals
 * the `[data-theme]` values the themes package actually styles.
 */
export const THEMES = [
  'light',
  'dark',
  'warm',
  'flat',
  'minimal',
  'midnight',
  'night',
  'graphite',
  'graphite-dark',
  'pastel',
  'brutalist',
  'corporate',
  'terminal',
  'cyberpunk',
  'arcade',
] as const

export type ThemeName = (typeof THEMES)[number]

export type RegistryNamespaceConfig =
  | string
  | { url: string; headers?: Record<string, string>; params?: Record<string, string> }

export interface CascadeConfig {
  /** URL of the registry.json index. */
  registry: string
  /** Directory (relative to project root) where components are written. */
  outputDir: string
  /** Default theme imported by `cascade init`. */
  theme: ThemeName
  /** Namespace → registry URL template (with {name} placeholder) or auth config. */
  registries?: Record<string, RegistryNamespaceConfig>
  /** Whether to copy test files (*.contract.test.tsx) when adding components. */
  tests?: boolean
}

export const DEFAULT_CONFIG: CascadeConfig = {
  // Canonical hosted registry index (served from the landing site, documented in
  // llms.txt). Prefer this over a branch's GitHub raw URL, which 404s for
  // unauthenticated/private-repo requests and breaks `cascivo list`/`add`.
  registry: `${CASCIVO_HOST}/registry.json`,
  outputDir: 'src/components/ui',
  theme: 'light',
}

const CONFIG_FILES = ['cascivo.config.ts', 'cascivo.config.js', 'cascivo.config.mjs']

/** Apply defaults over a (possibly partial) user config object. */
export function resolveConfig(partial: Partial<CascadeConfig> | null | undefined): CascadeConfig {
  return { ...DEFAULT_CONFIG, ...partial }
}

/** Let env vars override config — used by the MCP server to pass `outputDir`. */
export function applyEnvOverrides(
  config: CascadeConfig,
  env: NodeJS.ProcessEnv = process.env,
): CascadeConfig {
  return {
    ...config,
    ...(env.CASCIVO_REGISTRY ? { registry: env.CASCIVO_REGISTRY } : {}),
    ...(env.CASCIVO_OUTPUT_DIR ? { outputDir: env.CASCIVO_OUTPUT_DIR } : {}),
  }
}

/** A cascivo.config that exists but cannot be used. The CLI prints the message and exits 1. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

const CONFIG_KEYS = ['registry', 'outputDir', 'theme', 'registries', 'tests'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A `Record<string, string>` field (`headers`, `params`), or a ConfigError naming the bad entry. */
function stringRecord(value: unknown, at: string, file: string): Record<string, string> {
  if (!isRecord(value)) throw new ConfigError(`${file}: "${at}" must be an object of strings.`)
  const out: Record<string, string> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== 'string') {
      throw new ConfigError(`${file}: "${at}.${key}" must be a string.`)
    }
    out[key] = entry
  }
  return out
}

function namespaceConfig(value: unknown, at: string, file: string): RegistryNamespaceConfig {
  if (typeof value === 'string') return value
  if (!isRecord(value) || typeof value.url !== 'string') {
    throw new ConfigError(
      `${file}: "${at}" must be a URL template string or { url, headers?, params? }.`,
    )
  }
  return {
    url: value.url,
    ...(value.headers === undefined
      ? {}
      : { headers: stringRecord(value.headers, `${at}.headers`, file) }),
    ...(value.params === undefined
      ? {}
      : { params: stringRecord(value.params, `${at}.params`, file) }),
  }
}

/**
 * Validate a loaded config value. The module is the adopter's code, so its export is bound as
 * `unknown` and checked field by field; a field of the wrong type throws (a config that says
 * `outputDir: 42` must not quietly write to the default directory). Unknown keys only warn, so
 * a config written for a newer CLI still loads.
 */
export function parseConfig(
  raw: unknown,
  file: string,
): { config: Partial<CascadeConfig>; warnings: string[] } {
  if (!isRecord(raw)) {
    throw new ConfigError(`${file} must export an object (export default { … }).`)
  }
  const config: Partial<CascadeConfig> = {}
  const warnings: string[] = []
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue
    switch (key) {
      case 'registry':
      case 'outputDir':
        if (typeof value !== 'string') throw new ConfigError(`${file}: "${key}" must be a string.`)
        config[key] = value
        break
      case 'theme': {
        const theme = THEMES.find((t) => t === value)
        if (theme === undefined) {
          throw new ConfigError(`${file}: "theme" must be one of ${THEMES.join(', ')}.`)
        }
        config.theme = theme
        break
      }
      case 'tests':
        if (typeof value !== 'boolean') throw new ConfigError(`${file}: "tests" must be a boolean.`)
        config.tests = value
        break
      case 'registries': {
        if (!isRecord(value)) throw new ConfigError(`${file}: "registries" must be an object.`)
        const registries: Record<string, RegistryNamespaceConfig> = {}
        for (const [ns, entry] of Object.entries(value)) {
          registries[ns] = namespaceConfig(entry, `registries.${ns}`, file)
        }
        config.registries = registries
        break
      }
      default:
        warnings.push(
          `[warn] Unknown key "${key}" in ${file} (ignored). Known keys: ${CONFIG_KEYS.join(', ')}.`,
        )
    }
  }
  return { config, warnings }
}

/** Node without type stripping (< 22.18) cannot import a .ts file at all. */
function isTypeScriptUnsupported(error: unknown, file: string): boolean {
  return (
    file.endsWith('.ts') &&
    isRecord(error) &&
    (error.code === 'ERR_UNKNOWN_FILE_EXTENSION' ||
      error.code === 'ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING')
  )
}

/**
 * Locate and load `cascivo.config.{ts,js,mjs}` from `cwd`. Falls back to the default config
 * only when no file is found. A file that fails to load or validate throws a ConfigError: the
 * old silent fallback wrote components to the default directory under a broken config. The one
 * exception is a Node that cannot import TypeScript at all, which warns and uses the defaults.
 * Env vars (`CASCIVO_REGISTRY`, `CASCIVO_OUTPUT_DIR`) take precedence.
 */
export async function loadConfig(
  cwd: string = process.cwd(),
  importModule: (url: string) => Promise<unknown> = (url) => import(url),
): Promise<CascadeConfig> {
  for (const file of CONFIG_FILES) {
    const path = join(cwd, file)
    if (!existsSync(path)) continue
    let mod: unknown
    try {
      mod = await importModule(pathToFileURL(path).href)
    } catch (e) {
      if (isTypeScriptUnsupported(e, file)) {
        console.warn(
          `[warn] Node ${process.version} cannot load ${file} (no TypeScript support); using the ` +
            'default config. Use Node 22.18 or newer, or rename it to cascivo.config.mjs.',
        )
        return applyEnvOverrides(resolveConfig(null))
      }
      throw new ConfigError(`Could not load ${path}: ${e instanceof Error ? e.message : String(e)}`)
    }
    // `export default {…}`, or (no default export) the module's named exports.
    const raw = isRecord(mod) && 'default' in mod ? mod.default : mod
    const { config, warnings } = parseConfig(raw, file)
    for (const warning of warnings) console.warn(warning)
    return applyEnvOverrides(resolveConfig(config))
  }
  return applyEnvOverrides(resolveConfig(null))
}

export type PackageManager = 'pnpm' | 'yarn' | 'npm' | 'bun'

/** Narrow an arbitrary string to a known PackageManager. */
export function isPackageManager(value: string | undefined): value is PackageManager {
  return value === 'pnpm' || value === 'yarn' || value === 'npm' || value === 'bun'
}

/**
 * Lock files in probe order. `bun.lock` (bun ≥ 1.2 text lockfile) sits beside the
 * legacy binary `bun.lockb`; `package-lock.json` is npm's marker so a walk that
 * reaches an npm workspace root still resolves to npm rather than the default.
 */
const PM_LOCKFILES: readonly [string, PackageManager][] = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lockb', 'bun'],
  ['bun.lock', 'bun'],
  ['package-lock.json', 'npm'],
]

/** The package manager that invoked this process, from `npm_config_user_agent`. */
function pmFromUserAgent(ua: string | undefined): PackageManager | undefined {
  if (!ua) return undefined
  const name = ua.split('/')[0]
  return isPackageManager(name) ? name : undefined
}

/** The `packageManager` corepack field of a package.json, if it names a known PM. */
function pmFromPackageJson(dir: string): PackageManager | undefined {
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      packageManager?: string
    }
    const name = pkg.packageManager?.split('@')[0]
    return isPackageManager(name) ? name : undefined
  } catch {
    return undefined
  }
}

/**
 * Detect the package manager in use. Precedence, highest first:
 *   1. explicit override (the `--package-manager`/`--pm` flag)
 *   2. `CASCIVO_PACKAGE_MANAGER` env var
 *   3. `npm_config_user_agent` (the PM that spawned the CLI, e.g. `pnpm dlx`)
 *   4. an upward walk from `cwd` for a lock file or `packageManager` field —
 *      this is what makes detection work inside a workspace, where the lock
 *      file lives at the repo root, not in the app subdirectory the user runs
 *      the CLI from. The walk stops after a directory containing `.git`.
 *   5. default `npm`.
 */
export function detectPackageManager(
  cwd: string = process.cwd(),
  opts: {
    override?: string
    env?: NodeJS.ProcessEnv
    /**
     * Let a lock file found by walking up from `cwd` outrank `npm_config_user_agent`.
     *
     * For `init`/`add`, which run *inside* an existing project, the user agent is the right
     * first signal: it is the tool the developer just invoked. For `create` it is the wrong
     * one. `npx cascivo create` always reports a `npm/…` agent regardless of what the
     * surrounding workspace uses, and it short-circuited before the walk-up ever ran — so a
     * 2026-08-14 adopter scaffolding into a pnpm workspace with a root `pnpm-lock.yaml` was
     * told to run `npm install`. Where the new project LANDS is a stronger signal than which
     * launcher started the CLI.
     */
    preferLockfileOverUserAgent?: boolean
  } = {},
): PackageManager {
  const env = opts.env ?? process.env

  if (isPackageManager(opts.override)) return opts.override

  const envPm = env.CASCIVO_PACKAGE_MANAGER
  if (isPackageManager(envPm)) return envPm

  const uaPm = pmFromUserAgent(env.npm_config_user_agent)
  if (uaPm && !opts.preferLockfileOverUserAgent) return uaPm

  let current = cwd
  for (;;) {
    for (const [file, pm] of PM_LOCKFILES) {
      if (existsSync(join(current, file))) return pm
    }
    const fromField = pmFromPackageJson(current)
    if (fromField) return fromField
    // A `.git` directory marks the repo root — do not walk past it.
    if (existsSync(join(current, '.git'))) break
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }

  // No lock file anywhere up the tree: fall back to the launcher, which for a brand-new
  // project in an empty directory is the only signal there is.
  return uaPm ?? 'npm'
}

/**
 * Pin every `@cascivo/*` package to an explicit version specifier.
 *
 * A bare name lets the package manager reuse whatever it already has resolvable. In a pnpm
 * workspace a sibling package's lockfile entry won and `@cascivo/i18n` resolved to **0.2.14**
 * while latest was **0.16.0** — then cascivo warned the adopter about the version it had
 * just installed itself. `add name@latest` (or the registry's known floor) makes the intent
 * explicit instead of leaving it to resolution order.
 *
 * Non-cascivo packages (`@preact/signals-react`) keep their bare name: their version is the
 * app's business, and cascivo has no floor to assert.
 */
export function pinSpecifier(pkg: string, floors: Record<string, string> = {}): string {
  if (!pkg.startsWith('@cascivo/') && pkg !== 'cascivo') return pkg
  if (pkg.includes('@', 1)) return pkg // already carries an explicit version
  const floor = floors[pkg]
  // `>=x.y.z` is not an installable specifier on its own; widen it to a range the package
  // manager understands, so a known floor is honoured rather than silently ignored.
  if (floor?.startsWith('>=')) return `${pkg}@${floor.slice(2)} - x`
  return `${pkg}@latest`
}

/**
 * The flag that makes each package manager write `1.2.3` rather than `^1.2.3`.
 *
 * Every cascivo doc tells adopters to pin exact versions, and no documented command did it:
 * the CLI resolved `pkg@latest`, which the package manager still records with a caret, so an
 * adopter ended up with carets *by following the instruction* (2026-08-31 report §26).
 * yarn and bun spell the flag `--exact`; npm and pnpm spell it `--save-exact`.
 */
function exactFlag(pm: PackageManager): string {
  return pm === 'yarn' || pm === 'bun' ? '--exact' : '--save-exact'
}

/** The install subcommand each package manager uses to add dependencies. */
export function installCommand(
  pm: PackageManager,
  packages: string[],
  opts: { dev?: boolean; floors?: Record<string, string>; pin?: string } = {},
): [string, string[]] {
  const verb = pm === 'npm' ? 'install' : 'add'
  const devFlag = opts.dev ? [pm === 'npm' ? '--save-dev' : '-D'] : []
  const specs = packages.map((p) =>
    opts.pin && (p.startsWith('@cascivo/') || p === 'cascivo')
      ? `${p}@${opts.pin}`
      : pinSpecifier(p, opts.floors ?? {}),
  )
  return [pm, [verb, ...devFlag, exactFlag(pm), ...specs]]
}

/** Human-readable install command a user can copy-paste, e.g. `pnpm add -D cascivo`. */
export function installHint(
  pm: PackageManager,
  packages: string[],
  opts: { dev?: boolean } = {},
): string {
  const [cmd, args] = installCommand(pm, packages, opts)
  return `${cmd} ${args.join(' ')}`
}
