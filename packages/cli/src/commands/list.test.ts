import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RegistryComponent } from '../utils/registry.js'
import { formatList, list, listRows } from './list.js'

const components: RegistryComponent[] = [
  {
    name: 'button',
    description: 'Triggers an action',
    category: 'inputs',
    version: '0.0.0',
    files: [],
    dependencies: [],
    tags: [],
  },
  {
    name: 'card',
    description: 'A surface',
    category: 'display',
    version: '0.0.0',
    files: [],
    dependencies: [],
    tags: [],
  },
]

const typedComponents: RegistryComponent[] = [
  {
    name: 'button',
    type: 'component',
    description: 'Triggers an action',
    category: 'inputs',
    version: '0.0.0',
    files: [],
    dependencies: [],
    tags: [],
  },
  {
    name: 'layout/app-shell',
    type: 'layout',
    description: 'Full-page app shell',
    category: 'layout',
    version: '0.0.0',
    files: [],
    dependencies: [],
    tags: [],
  },
  {
    name: 'block/users-table',
    type: 'block',
    description: 'Users data table',
    category: 'display',
    version: '0.0.0',
    files: [],
    dependencies: [],
    tags: [],
  },
]

describe('formatList', () => {
  it('renders an aligned table with a header', () => {
    const out = formatList(components)
    const lines = out.split('\n')
    expect(lines[0]).toMatch(/^Name\s+Category\s+Description$/)
    expect(out).toContain('button')
    expect(out).toContain('card')
  })

  it('pads the name column to align rows', () => {
    const lines = formatList(components).split('\n')
    const buttonRow = lines.find((l) => l.startsWith('button'))!
    expect(buttonRow).toMatch(/^button\s{2,}inputs/)
  })

  it('handles an empty list', () => {
    expect(formatList([])).toBe('No components found.')
  })

  it('groups output by type with section headers', () => {
    const out = formatList(typedComponents)
    expect(out).toContain('Components')
    expect(out).toContain('Layouts')
    expect(out).toContain('Blocks')
  })

  it('places each entry under its correct type section', () => {
    const out = formatList(typedComponents)
    const componentsIdx = out.indexOf('Components')
    const layoutsIdx = out.indexOf('Layouts')
    const blocksIdx = out.indexOf('Blocks')
    const buttonIdx = out.indexOf('button')
    const appShellIdx = out.indexOf('layout/app-shell')
    const usersTableIdx = out.indexOf('block/users-table')

    // Each entry should appear after its section header and before the next one.
    expect(buttonIdx).toBeGreaterThan(componentsIdx)
    expect(buttonIdx).toBeLessThan(layoutsIdx)
    expect(appShellIdx).toBeGreaterThan(layoutsIdx)
    expect(appShellIdx).toBeLessThan(blocksIdx)
    expect(usersTableIdx).toBeGreaterThan(blocksIdx)
  })

  it('renders flat (no section headers) when no entries have a type', () => {
    const out = formatList(components)
    expect(out).not.toContain('Components')
    expect(out).not.toContain('Layouts')
  })
})

describe('formatList width', () => {
  const long: RegistryComponent[] = [
    {
      name: 'button',
      description: 'A very long description that goes on and on well past any terminal edge',
      category: 'inputs',
      version: '0.0.0',
      files: [],
      dependencies: [],
      tags: [],
      meta: { name: 'Button' },
      deprecated: { since: '1.0.0', replacement: 'action' },
    },
  ]

  it('truncates the description column to the given width with an ellipsis', () => {
    const lines = formatList(long, { width: 60 }).split('\n')
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(60)
    const row = lines.find((l) => l.startsWith('button'))!
    expect(row).toContain('…')
    // The deprecation marker is what the row is for; it survives truncation.
    expect(row).toContain('deprecated → action')
  })

  it('leaves rows whole without a width', () => {
    expect(formatList(long)).toContain('past any terminal edge')
  })
})

describe('list (registry mocked)', () => {
  let dir: string
  let out: string[]
  const REGISTRY = {
    version: '1.0.0',
    generatedAt: '',
    components: [
      {
        name: 'button',
        type: 'component',
        description: 'Triggers an action',
        category: 'inputs',
        version: '1.2.0',
        tags: [],
        aliases: ['Btn'],
      },
      {
        name: 'chart/area-chart',
        type: 'chart',
        description: 'Area chart',
        category: 'charts',
        version: '1.0.0',
        tags: [],
        install: '@cascivo/charts',
      },
    ],
  }

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascivo-list-test-'))
    vi.stubEnv('CASCIVO_CACHE_DIR', dir)
    out = []
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      out.push(a.join(' '))
    })
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(JSON.stringify(REGISTRY)),
    )
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    await rm(dir, { recursive: true, force: true })
  })

  const config = {
    registry: 'https://example.com/registry.json',
    outputDir: 'src/components',
    theme: 'light' as const,
  }

  it('--json prints only machine-readable rows', async () => {
    await list(config, { json: true })
    const rows = JSON.parse(out.join('\n')) as unknown
    expect(rows).toEqual([
      {
        name: 'button',
        type: 'component',
        category: 'inputs',
        version: '1.2.0',
        description: 'Triggers an action',
        aliases: ['Btn'],
      },
      {
        name: 'chart/area-chart',
        type: 'chart',
        category: 'charts',
        version: '1.0.0',
        description: 'Area chart',
        install: '@cascivo/charts',
      },
    ])
  })

  it('reads the registry once across two runs (disk cache)', async () => {
    await list(config, { json: true })
    await list(config)
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1)
    expect(out.join('\n')).toContain('Tip:')
  })

  it('listRows keeps optional fields off rows that lack them', () => {
    const [row] = listRows([
      {
        name: 'x',
        description: '',
        category: '',
        version: '0.0.0',
        files: [],
        dependencies: [],
        tags: [],
        meta: { name: 'X' },
      },
    ])
    expect(row).toEqual({ name: 'x', category: '', version: '0.0.0', description: '' })
  })
})
