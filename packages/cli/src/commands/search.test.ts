import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { search } from './search.js'

const REGISTRY = {
  version: '1.0.0',
  generatedAt: '',
  components: [
    { name: 'button', description: 'Triggers an action', version: '1.2.0', tags: ['action'] },
    { name: 'badge', description: 'A small label', version: '1.0.0', tags: [] },
  ],
}

const config = {
  registry: 'https://example.com/registry.json',
  outputDir: 'src/components',
  theme: 'light' as const,
}

describe('search', () => {
  let dir: string
  let out: string[]

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascivo-search-test-'))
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

  it('--json prints the matching rows as JSON and keeps the flag out of the query', async () => {
    await search(['action', '--json'], config)
    expect(JSON.parse(out.join('\n'))).toEqual([
      { name: 'button', version: '1.2.0', description: 'Triggers an action' },
    ])
  })

  it('--json prints [] when nothing matches', async () => {
    await search(['--json', 'zzz'], config)
    expect(JSON.parse(out.join('\n'))).toEqual([])
  })

  it('prints a line per result without --json', async () => {
    await search(['label'], config)
    expect(out).toEqual(['badge@1.0.0 — A small label'])
  })

  it('suggests the nearest names when nothing matches a typo', async () => {
    await search(['buton'], config)
    expect(out).toEqual(['No results found. Did you mean: button?'])
  })

  it('points at `cascivo list` when nothing is near', async () => {
    await search(['zzzzzzzz'], config)
    expect(out.join('\n')).toContain('cascivo list')
  })

  it('exits 1 with usage when there is no query', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await search([], config)
      expect(process.exitCode).toBe(1)
    } finally {
      process.exitCode = undefined
    }
  })

  it('serves a repeat search from the disk cache', async () => {
    await search(['button'], config)
    await search(['badge'], config)
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1)
  })
})
