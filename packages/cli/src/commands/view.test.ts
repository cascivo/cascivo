import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RegistryItem } from '@cascivo/registry'
import { CACHE_TTL_MS } from '../utils/http.js'
import { formatItem, view } from './view.js'

const TEMPLATE: RegistryItem = {
  schemaVersion: 2,
  name: 'dashboard',
  type: 'template',
  description: 'An analytics dashboard template',
  version: '1.0.0',
  license: 'MIT',
  files: [{ url: 'https://example.com/dashboard.tsx', target: 'src/pages/dashboard.tsx' }],
  dependencies: [],
  registryDependencies: ['card', 'line-chart'],
  tags: ['dashboard'],
  meta: {
    intent: 'Analytics dashboard',
    framework: 'react-vite',
    category: 'dashboard',
    screenshots: [{ light: 'https://example.com/light.png', alt: 'preview' }],
    demoUrl: 'https://example.github.io/demo',
    fileRoles: { 'src/pages/dashboard.tsx': 'page' },
    pages: [{ name: 'Dashboard', target: 'src/pages/dashboard.tsx' }],
  },
}

describe('formatItem (template)', () => {
  it('renders template intent, framework, demo, and pages', () => {
    const out = formatItem(TEMPLATE)
    expect(out).toContain('Template: Analytics dashboard')
    expect(out).toContain('Framework: react-vite')
    expect(out).toContain('Demo: https://example.github.io/demo')
    expect(out).toContain('Dashboard → src/pages/dashboard.tsx')
  })

  it('labels registry deps as Components for a template', () => {
    expect(formatItem(TEMPLATE)).toContain('Components: card, line-chart')
  })

  it('shows the file target arrow', () => {
    expect(formatItem(TEMPLATE)).toContain('→ src/pages/dashboard.tsx')
  })
})

describe('formatItem (component)', () => {
  const component: RegistryItem = {
    schemaVersion: 2,
    name: 'button',
    type: 'component',
    description: 'A button',
    version: '1.0.0',
    files: [{ url: 'https://example.com/button.tsx' }],
    dependencies: ['@cascivo/core'],
    registryDependencies: ['icon'],
    tags: ['input'],
  }

  it('uses the Registry dependencies label and omits template fields', () => {
    const out = formatItem(component)
    expect(out).toContain('Registry dependencies: icon')
    expect(out).not.toContain('Template:')
  })
})

describe('formatItem (distribution channel)', () => {
  const CHART: RegistryItem = {
    schemaVersion: 2,
    name: 'chart/area-chart',
    type: 'chart',
    description: 'Area chart',
    version: '0.4.1',
    files: [],
    install: '@cascivo/charts',
    styles: '@cascivo/charts/styles.css',
    dependencies: ['@cascivo/charts'],
    tags: ['chart'],
  }

  it('shows the npm package and required stylesheet for an npm-distributed item', () => {
    const out = formatItem(CHART)
    expect(out).toContain('Distribution: npm package — pnpm add @cascivo/charts')
    expect(out).toContain("Stylesheet: import '@cascivo/charts/styles.css' (required)")
  })

  it('shows the copy-paste path for a plain component', () => {
    const out = formatItem({
      schemaVersion: 2,
      name: 'button',
      type: 'component',
      description: 'Button',
      version: '0.4.1',
      files: [{ url: 'https://example.com/button.tsx' }],
      dependencies: [],
      tags: [],
    })
    expect(out).toContain('Distribution: copy-paste — npx cascivo add button')
  })
})

describe('view (network mocked)', () => {
  let dir: string
  let out: string[]
  let body: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascivo-view-test-'))
    vi.stubEnv('CASCIVO_CACHE_DIR', dir)
    out = []
    body = JSON.stringify(TEMPLATE)
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
      out.push(a.join(' '))
    })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(body))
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

  it('serves a repeat view from the disk cache', async () => {
    await view(['dashboard'], config)
    await view(['dashboard'], config)
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(globalThis.fetch).mock.calls[0]?.[0]).toBe(
      'https://example.com/r/dashboard.json',
    )
    expect(out.join('\n')).toContain('Template: Analytics dashboard')
  })

  it('revalidates after the TTL rather than trusting the copy forever', async () => {
    let now = 5_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    await view(['dashboard'], config)
    now += CACHE_TTL_MS + 1
    await view(['dashboard'], config)
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(2)
  })

  it('reports a 404 as not found with the nearest names, and exits 1', async () => {
    const errors: string[] = []
    vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
      errors.push(a.join(' '))
    })
    vi.mocked(globalThis.fetch).mockImplementation(async (input) =>
      String(input).endsWith('/registry.json')
        ? new Response(
            JSON.stringify({ components: [{ name: 'button' }, { name: 'badge' }], templates: [] }),
          )
        : new Response('missing', { status: 404 }),
    )
    try {
      await view(['buton'], config)
      const out = errors.join('\n')
      expect(out).toContain('"buton" was not found')
      expect(out).toContain('Did you mean: button')
      expect(out).not.toMatch(/internet connection/)
      expect(process.exitCode).toBe(1)
    } finally {
      process.exitCode = undefined
    }
  })

  it('rejects an item that fails validation', async () => {
    body = '{"name":"x"}'
    await expect(view(['x'], config)).rejects.toThrow()
  })
})
