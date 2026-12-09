import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyEnvOverrides,
  ConfigError,
  DEFAULT_CONFIG,
  detectPackageManager,
  installCommand,
  installHint,
  isPackageManager,
  loadConfig,
  parseConfig,
  resolveConfig,
} from './config.js'

describe('applyEnvOverrides', () => {
  it('returns the config unchanged when no env vars are set', () => {
    expect(applyEnvOverrides(DEFAULT_CONFIG, {})).toEqual(DEFAULT_CONFIG)
  })

  it('overrides outputDir and registry from env vars', () => {
    const config = applyEnvOverrides(DEFAULT_CONFIG, {
      CASCIVO_OUTPUT_DIR: 'app/ui',
      CASCIVO_REGISTRY: 'https://example.com/r.json',
    })
    expect(config.outputDir).toBe('app/ui')
    expect(config.registry).toBe('https://example.com/r.json')
    expect(config.theme).toBe(DEFAULT_CONFIG.theme)
  })
})

describe('resolveConfig', () => {
  it('returns defaults for null/undefined', () => {
    expect(resolveConfig(null)).toEqual(DEFAULT_CONFIG)
    expect(resolveConfig(undefined)).toEqual(DEFAULT_CONFIG)
  })

  it('overrides only provided keys', () => {
    const config = resolveConfig({ outputDir: 'app/ui', theme: 'dark' })
    expect(config.outputDir).toBe('app/ui')
    expect(config.theme).toBe('dark')
    expect(config.registry).toBe(DEFAULT_CONFIG.registry)
  })
})

describe('detectPackageManager', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascade-pm-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  // Pass an empty env so the test runner's own npm_config_user_agent (pnpm)
  // doesn't shadow the lock-file signal these cases are checking.
  it('defaults to npm when no lock file exists', () => {
    expect(detectPackageManager(dir, { env: {} })).toBe('npm')
  })

  it('detects pnpm from pnpm-lock.yaml', async () => {
    await writeFile(join(dir, 'pnpm-lock.yaml'), '')
    expect(detectPackageManager(dir, { env: {} })).toBe('pnpm')
  })

  it('detects yarn from yarn.lock', async () => {
    await writeFile(join(dir, 'yarn.lock'), '')
    expect(detectPackageManager(dir, { env: {} })).toBe('yarn')
  })

  it('detects bun from the text lockfile bun.lock', async () => {
    await writeFile(join(dir, 'bun.lock'), '')
    expect(detectPackageManager(dir, { env: {} })).toBe('bun')
  })

  it('walks up to a workspace-root lock file from an app subdirectory', async () => {
    // pnpm monorepo: lock file at the root, CLI run from apps/web (the report's case).
    await writeFile(join(dir, 'pnpm-lock.yaml'), '')
    const appDir = join(dir, 'apps', 'web')
    await mkdir(appDir, { recursive: true })
    expect(detectPackageManager(appDir, { env: {} })).toBe('pnpm')
  })

  it('reads the packageManager corepack field when no lock file exists', async () => {
    await writeFile(join(dir, 'package.json'), JSON.stringify({ packageManager: 'yarn@4.2.0' }))
    expect(detectPackageManager(dir, { env: {} })).toBe('yarn')
  })

  it('does not walk past a directory containing .git', async () => {
    // Lock file above the repo boundary must not be picked up.
    await writeFile(join(dir, 'pnpm-lock.yaml'), '')
    const repo = join(dir, 'repo')
    await mkdir(join(repo, '.git'), { recursive: true })
    expect(detectPackageManager(repo, { env: {} })).toBe('npm')
  })

  it('prefers npm_config_user_agent over a lock file in cwd', async () => {
    await writeFile(join(dir, 'package-lock.json'), '')
    expect(
      detectPackageManager(dir, { env: { npm_config_user_agent: 'pnpm/9.0.0 npm/? node/v22' } }),
    ).toBe('pnpm')
  })

  it('lets a lock file outrank the user agent when preferLockfileOverUserAgent is set', async () => {
    // `cascivo create` passes this. `npx cascivo create` always reports an npm user agent
    // regardless of the surrounding workspace, and that used to short-circuit before the
    // lock-file walk-up ran — so scaffolding into a pnpm workspace printed `npm install`
    // (2026-08-14 §11). Where the project lands beats which launcher started the CLI.
    await writeFile(join(dir, 'pnpm-lock.yaml'), '')
    expect(
      detectPackageManager(dir, {
        preferLockfileOverUserAgent: true,
        env: { npm_config_user_agent: 'npm/10.9.0 node/v22' },
      }),
    ).toBe('pnpm')
  })

  it('still falls back to the user agent when no lock file exists anywhere', async () => {
    // The empty-directory case `create` was originally written for: with nothing to walk up
    // to, the launcher is the only signal there is.
    expect(
      detectPackageManager(dir, {
        preferLockfileOverUserAgent: true,
        env: { npm_config_user_agent: 'yarn/4.2.0 npm/? node/v22' },
      }),
    ).toBe('yarn')
  })

  it('prefers the CASCIVO_PACKAGE_MANAGER env var over the user agent', async () => {
    expect(
      detectPackageManager(dir, {
        env: { CASCIVO_PACKAGE_MANAGER: 'bun', npm_config_user_agent: 'pnpm/9.0.0' },
      }),
    ).toBe('bun')
  })

  it('prefers an explicit override above everything else', async () => {
    await writeFile(join(dir, 'pnpm-lock.yaml'), '')
    expect(
      detectPackageManager(dir, {
        override: 'yarn',
        env: { CASCIVO_PACKAGE_MANAGER: 'bun', npm_config_user_agent: 'npm/10' },
      }),
    ).toBe('yarn')
  })

  it('ignores an invalid override and falls through', async () => {
    await writeFile(join(dir, 'pnpm-lock.yaml'), '')
    expect(detectPackageManager(dir, { override: 'rush', env: {} })).toBe('pnpm')
  })
})

describe('isPackageManager', () => {
  it('accepts known managers and rejects the rest', () => {
    expect(isPackageManager('pnpm')).toBe(true)
    expect(isPackageManager('bun')).toBe(true)
    expect(isPackageManager('rush')).toBe(false)
    expect(isPackageManager(undefined)).toBe(false)
  })
})

describe('installCommand', () => {
  it('uses "install" for npm and "add" otherwise', () => {
    expect(installCommand('npm', ['react'])).toEqual(['npm', ['install', '--save-exact', 'react']])
    expect(installCommand('pnpm', ['react'])).toEqual(['pnpm', ['add', '--save-exact', 'react']])
  })

  it('adds the dev flag per package manager', () => {
    expect(installCommand('npm', ['cascivo'], { dev: true })).toEqual([
      'npm',
      ['install', '--save-dev', '--save-exact', 'cascivo@latest'],
    ])
    expect(installCommand('pnpm', ['cascivo'], { dev: true })).toEqual([
      'pnpm',
      ['add', '-D', '--save-exact', 'cascivo@latest'],
    ])
  })

  it('pins every cascivo package to an explicit version', () => {
    // A bare name lets the package manager reuse whatever it already has resolvable. In a
    // pnpm workspace a sibling's lockfile entry won and @cascivo/i18n resolved to 0.2.14
    // while latest was 0.16.0 — then cascivo warned about the version it had just installed.
    const [, args] = installCommand('pnpm', ['@cascivo/core', '@cascivo/tokens'])
    for (const arg of args.slice(2)) {
      expect(arg, `${arg} must carry a version specifier`).toMatch(/@cascivo\/[a-z-]+@.+/)
    }
  })

  it("leaves non-cascivo packages bare — their version is the app's business", () => {
    expect(installCommand('pnpm', ['@preact/signals-react'])).toEqual([
      'pnpm',
      ['add', '--save-exact', '@preact/signals-react'],
    ])
  })

  it('honours a registry peer floor instead of silently ignoring it', () => {
    const [, args] = installCommand('pnpm', ['@cascivo/i18n'], {
      floors: { '@cascivo/i18n': '>=0.2.1' },
    })
    // `>=x.y.z` is not installable on its own, so it is widened to a real range.
    expect(args).toEqual(['add', '--save-exact', '@cascivo/i18n@0.2.1 - x'])
  })

  /*
   * Every cascivo doc says "pin exact versions (no ^)" and no documented command did it —
   * `pkg@latest` still gets recorded with a caret, so an adopter ended up with carets by
   * following the instruction (2026-08-31 report §26). yarn and bun spell the flag
   * differently, which is the part that is easy to get wrong.
   */
  it('writes exact versions, using each package manager’s own spelling of the flag', () => {
    for (const [pm, flag] of [
      ['npm', '--save-exact'],
      ['pnpm', '--save-exact'],
      ['yarn', '--exact'],
      ['bun', '--exact'],
    ] as const) {
      const [, args] = installCommand(pm, ['@cascivo/core'])
      expect(args, `${pm} must pin exactly`).toContain(flag)
    }
  })

  it('respects an explicit --pin', () => {
    const [, args] = installCommand('pnpm', ['@cascivo/core'], { pin: '0.16.0' })
    expect(args).toEqual(['add', '--save-exact', '@cascivo/core@0.16.0'])
  })
})

describe('installHint', () => {
  it('renders a copy-pasteable command string', () => {
    // Delegates to installCommand, so the hint is exactly what the CLI itself runs —
    // a recovery command that differs from the failed one is a trap.
    expect(installHint('pnpm', ['@cascivo/core', '@cascivo/tokens'])).toBe(
      'pnpm add --save-exact @cascivo/core@latest @cascivo/tokens@latest',
    )
    expect(installHint('npm', ['cascivo'], { dev: true })).toBe(
      'npm install --save-dev --save-exact cascivo@latest',
    )
  })
})

describe('resolveConfig back-compat (no registries key)', () => {
  it('pre-v11 configs without registries key stay valid', () => {
    const config = resolveConfig({ outputDir: 'app/ui' })
    expect(config.registries).toBeUndefined()
    expect(config.registry).toBe(DEFAULT_CONFIG.registry)
  })
})

describe('loadConfig', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascade-cfg-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('falls back to defaults when no config file exists', async () => {
    expect(await loadConfig(dir)).toEqual(DEFAULT_CONFIG)
  })

  it('loads and merges a cascivo.config.ts default export', async () => {
    await writeFile(
      join(dir, 'cascivo.config.ts'),
      `export default { outputDir: 'lib/ui', theme: 'warm' }\n`,
    )
    const config = await loadConfig(dir)
    expect(config.outputDir).toBe('lib/ui')
    expect(config.theme).toBe('warm')
    expect(config.registry).toBe(DEFAULT_CONFIG.registry)
  })

  it.each([
    ['a config that throws', `throw new Error('boom')\n`, /cascivo\.config\.mjs.*boom/s],
    ['a syntax error', `export default {\n`, /Could not load .*cascivo\.config\.mjs/],
    ['a default export that is not an object', `export default 42\n`, /must export an object/],
    [
      'a non-string outputDir',
      `export default { outputDir: 42 }\n`,
      /"outputDir" must be a string/,
    ],
    ['an unknown theme', `export default { theme: 'nope' }\n`, /"theme" must be one of/],
    ['a non-boolean tests', `export default { tests: 'yes' }\n`, /"tests" must be a boolean/],
    [
      'a registry namespace without a url',
      `export default { registries: { '@acme': { headers: {} } } }\n`,
      /"registries\.@acme"/,
    ],
    [
      'a non-string header',
      `export default { registries: { '@acme': { url: 'https://a/{name}', headers: { a: 1 } } } }\n`,
      /"registries\.@acme\.headers\.a" must be a string/,
    ],
  ])('fails loudly on %s instead of silently using the defaults', async (_, source, message) => {
    // A broken config used to fall back to the default outputDir and write files there.
    await writeFile(join(dir, 'cascivo.config.mjs'), source)
    await expect(loadConfig(dir)).rejects.toThrow(ConfigError)
    await expect(loadConfig(dir)).rejects.toThrow(message)
  })

  it('warns on unknown keys but still loads the known ones', async () => {
    await writeFile(
      join(dir, 'cascivo.config.mjs'),
      `export default { outputDir: 'lib/ui', outDir: 'typo', registries: { '@a': 'https://a/{name}.json' } }\n`,
    )
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const config = await loadConfig(dir)
      expect(config.outputDir).toBe('lib/ui')
      expect(config.registries).toEqual({ '@a': 'https://a/{name}.json' })
      expect(warn.mock.calls.join('\n')).toMatch(/Unknown key "outDir".*ignored/)
    } finally {
      warn.mockRestore()
    }
  })

  it('falls back to defaults, with a warning, when Node cannot load a .ts config at all', async () => {
    // Node < 22.18 has no type stripping; that is the runtime, not a broken config.
    await writeFile(join(dir, 'cascivo.config.ts'), `export default { outputDir: 'lib/ui' }\n`)
    const unsupported = Object.assign(new TypeError('Unknown file extension ".ts"'), {
      code: 'ERR_UNKNOWN_FILE_EXTENSION',
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const config = await loadConfig(dir, () => Promise.reject(unsupported))
      expect(config).toEqual(DEFAULT_CONFIG)
      expect(warn.mock.calls.join('\n')).toMatch(/cannot load cascivo\.config\.ts/)
    } finally {
      warn.mockRestore()
    }
  })

  it('parseConfig validates without importing anything', () => {
    expect(parseConfig({ theme: 'dark' }, 'x').config).toEqual({ theme: 'dark' })
    expect(parseConfig({ extra: 1 }, 'x').warnings[0]).toContain('"extra"')
    expect(() => parseConfig(null, 'x')).toThrow(ConfigError)
  })
})
