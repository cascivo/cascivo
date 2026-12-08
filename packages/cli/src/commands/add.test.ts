/**
 * Unit tests for prefix stripping and name resolution behaviour in the add
 * command. Network I/O is not exercised here — those paths are covered by e2e
 * tests.
 */
import { existsSync } from 'node:fs'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { add, resolveBareClosure, resolveTemplateTarget } from './add.js'
import { installPackages } from '../utils/exec.js'
import type { Registry, RegistryComponent } from '../utils/registry.js'

vi.mock('../utils/exec.js', () => ({
  installPackages: vi.fn().mockReturnValue(true),
}))

/**
 * Mirrors the outputName computation in add.ts so we can assert it without
 * wiring up HTTP mocks.
 */
function outputName(registryName: string): string {
  return registryName.includes('/') ? registryName.split('/').pop()! : registryName
}

describe('outputName (prefix stripping)', () => {
  it('returns the bare name for an unprefixed component', () => {
    expect(outputName('button')).toBe('button')
  })

  it('strips a layout/ prefix', () => {
    expect(outputName('layout/app-shell')).toBe('app-shell')
  })

  it('strips a block/ prefix', () => {
    expect(outputName('block/users-table-page')).toBe('users-table-page')
  })

  it('strips only the last segment for deeply nested names', () => {
    expect(outputName('a/b/c')).toBe('c')
  })
})

function comp(name: string, registryDependencies?: string[]): RegistryComponent {
  return {
    name,
    description: '',
    category: '',
    version: '0.0.0',
    files: [`https://example/${name}.tsx`],
    dependencies: [],
    tags: [],
    meta: { name },
    ...(registryDependencies ? { registryDependencies } : {}),
  }
}

function makeRegistry(...components: RegistryComponent[]): Registry {
  return { version: '0.0.0', generatedAt: '', components, blocks: [] }
}

describe('resolveBareClosure (transitive registry dependencies)', () => {
  it('pulls a component and its declared registry dependency', () => {
    const registry = makeRegistry(comp('shell-header', ['popover']), comp('popover'))
    const { resolved, missing } = resolveBareClosure(registry, ['shell-header'])
    expect(missing).toEqual([])
    expect(resolved.map((r) => r.entry.name)).toEqual(['shell-header', 'popover'])
    expect(resolved.find((r) => r.entry.name === 'shell-header')?.requested).toBe(true)
    expect(resolved.find((r) => r.entry.name === 'popover')?.requested).toBe(false)
  })

  it('resolves multiple registry dependencies (side-nav → popover + tooltip)', () => {
    const registry = makeRegistry(
      comp('side-nav', ['popover', 'tooltip']),
      comp('popover'),
      comp('tooltip'),
    )
    const { resolved } = resolveBareClosure(registry, ['side-nav'])
    expect(resolved.map((r) => r.entry.name).sort()).toEqual(['popover', 'side-nav', 'tooltip'])
  })

  it('installs a shared dependency exactly once across two requested components', () => {
    const registry = makeRegistry(
      comp('shell-header', ['popover']),
      comp('menu', ['popover']),
      comp('popover'),
    )
    const { resolved } = resolveBareClosure(registry, ['shell-header', 'menu'])
    const popovers = resolved.filter((r) => r.entry.name === 'popover')
    expect(popovers).toHaveLength(1)
  })

  it('terminates on a dependency cycle, installing each once', () => {
    const registry = makeRegistry(comp('a', ['b']), comp('b', ['a']))
    const { resolved } = resolveBareClosure(registry, ['a'])
    expect(resolved.map((r) => r.entry.name).sort()).toEqual(['a', 'b'])
  })

  it('reports an unknown name as missing without throwing', () => {
    const registry = makeRegistry(comp('button'))
    const { resolved, missing } = resolveBareClosure(registry, ['nope'])
    expect(resolved).toEqual([])
    expect(missing).toEqual(['nope'])
  })

  it('resolves a bare name to its namespaced entry via suffix match', () => {
    const registry = makeRegistry(comp('layout/flex'))
    const { resolved } = resolveBareClosure(registry, ['flex'])
    expect(resolved.map((r) => r.entry.name)).toEqual(['layout/flex'])
  })

  it('resolves naming aliases to the layout primitive (box → layout/flex)', () => {
    const registry = makeRegistry(comp('layout/flex'), comp('layout/spacer'))
    expect(resolveBareClosure(registry, ['box']).resolved[0]?.entry.name).toBe('layout/flex')
    expect(resolveBareClosure(registry, ['hstack']).resolved[0]?.entry.name).toBe('layout/flex')
    expect(resolveBareClosure(registry, ['gap']).resolved[0]?.entry.name).toBe('layout/spacer')
  })
})

describe('resolveTemplateTarget', () => {
  it('resolves a template file target relative to the project root', () => {
    expect(resolveTemplateTarget('/proj', 'src/pages/dashboard.tsx')).toBe(
      '/proj/src/pages/dashboard.tsx',
    )
  })

  it('normalizes nested relative segments', () => {
    expect(resolveTemplateTarget('/proj', './src/../src/app.tsx')).toBe('/proj/src/app.tsx')
  })

  // A template item's `target` comes from a registry over the network. Before
  // this check, each of these resolved cleanly and was handed to writeFileSafe.
  it.each(['../../.zshrc', '/etc/cron.d/pwn', 'src/../../escape.txt'])(
    'refuses to write outside the project for %j',
    (target) => {
      expect(() => resolveTemplateTarget('/proj', target)).toThrow(/Refusing to write outside/)
    },
  )
})

describe('add (bare-name path, network mocked)', () => {
  const REGISTRY = {
    version: '0.0.0',
    generatedAt: '',
    components: [
      {
        name: 'button',
        description: 'Triggers an action',
        category: 'inputs',
        version: '1.0.0',
        files: [
          'https://example.com/button/button.tsx',
          'https://example.com/button/button.module.css',
        ],
        dependencies: ['clsx'],
        peerVersions: { '@cascivo/i18n': '>=99.0.0' },
        tags: [],
        meta: { name: 'Button' },
      },
      {
        name: 'badge',
        description: 'A label',
        category: 'display',
        version: '1.0.0',
        files: ['https://example.com/badge/badge.tsx'],
        dependencies: [],
        tags: [],
        meta: { name: 'Badge' },
      },
    ],
    blocks: [],
    templates: [],
  }

  let dir: string
  let originalCwd: string
  let logs: string[]
  let errors: string[]
  let fetchedUrls: string[]

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascivo-add-test-'))
    originalCwd = process.cwd()
    process.chdir(dir)
    process.exitCode = undefined
    logs = []
    errors = []
    fetchedUrls = []
    vi.mocked(installPackages).mockClear()
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      logs.push(a.join(' '))
    })
    vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
      errors.push(a.join(' '))
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : (input as Request).url
      fetchedUrls.push(url)
      if (url.endsWith('registry.json')) return new Response(JSON.stringify(REGISTRY))
      return new Response('// source')
    })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    process.chdir(originalCwd)
    process.exitCode = undefined
    await rm(dir, { recursive: true, force: true })
  })

  const config = () => ({
    registry: 'https://example.com/registry.json',
    outputDir: join(dir, 'components'),
    theme: 'light' as const,
  })

  it('--dry-run prints the paths it would write and touches nothing', async () => {
    await add(['button'], config(), { dryRun: true })

    expect(existsSync(join(dir, 'components'))).toBe(false)
    expect(existsSync(join(dir, 'cascivo.lock'))).toBe(false)
    expect(await readdir(dir)).toEqual([])
    expect(vi.mocked(installPackages)).not.toHaveBeenCalled()
    // Only the registry index is read; component sources are not downloaded.
    expect(fetchedUrls.every((u) => u.endsWith('registry.json'))).toBe(true)
    expect(process.exitCode ?? 0).toBe(0)

    const out = logs.join('\n')
    expect(out).toContain(`would write ${join(dir, 'components', 'button', 'button.tsx')}`)
    expect(out).toContain(`would write ${join(dir, 'components', 'button', 'button.module.css')}`)
    expect(out).not.toMatch(/^Added /m)
    // The theme hint is a post-install side effect, not part of a preview.
    expect(out).not.toContain('Styling:')
  })

  it('exits 1 for an unknown name and suggests the nearest ones', async () => {
    await add(['buton'], config())

    expect(process.exitCode).toBe(1)
    const err = errors.join('\n')
    expect(err).toContain('Component "buton" not found')
    expect(err).toContain('Did you mean: button?')
    expect(existsSync(join(dir, 'cascivo.lock'))).toBe(false)
    expect(logs.join('\n')).not.toContain('Styling:')
  })

  it('still installs the known names when one is unknown, but exits 1', async () => {
    await add(['badge', 'zzzzzz'], config())

    expect(existsSync(join(dir, 'components', 'badge', 'badge.tsx'))).toBe(true)
    expect(process.exitCode).toBe(1)
    expect(errors.join('\n')).toContain('Component "zzzzzz" not found')
    expect(errors.join('\n')).not.toContain('Did you mean')
  })
})
