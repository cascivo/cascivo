/**
 * Tests for `cascivo update`. Registry, item and file fetches are mocked at the
 * module boundary (`fetchRegistry`, `fetchJson`, `fetchTextRetry`) so no network
 * I/O happens and nothing is written to the HTTP cache in the home directory.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { update } from './update.js'
import { createLock, readLock, sha256, updateLockEntry, writeLock } from '../utils/lock.js'
import { fetchJson, fetchTextRetry } from '../utils/http.js'
import { fetchRegistry } from '../utils/registry.js'
import type { Registry } from '../utils/registry.js'
import type { CascadeConfig } from '../utils/config.js'

vi.mock('../utils/http.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/http.js')>()),
  fetchJson: vi.fn(),
  fetchTextRetry: vi.fn(),
}))

vi.mock('../utils/registry.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/registry.js')>()),
  fetchRegistry: vi.fn(),
}))

const fetchJsonMock = vi.mocked(fetchJson)
const fetchTextMock = vi.mocked(fetchTextRetry)
const fetchRegistryMock = vi.mocked(fetchRegistry)

const BASE = 'https://example.com'
const config: CascadeConfig = {
  registry: `${BASE}/registry.json`,
  outputDir: 'components',
  theme: 'light',
}

const upstreamUrl = (file: string) => `${BASE}/v2/card/${file}`
const baseUrl = (file: string) => `${BASE}/v1/card/${file}`

function registryWith(version: string): Registry {
  return {
    version: '0.0.0',
    generatedAt: '',
    components: [
      {
        name: 'card',
        description: 'Card',
        category: 'display',
        version,
        files: [upstreamUrl('card.tsx'), upstreamUrl('card.module.css')],
        dependencies: [],
        tags: [],
        meta: { name: 'Card' },
      },
    ],
    blocks: [],
  }
}

/** Serve file contents by URL; a missing URL rejects like a 404. */
function serveFiles(files: Record<string, string>): void {
  fetchTextMock.mockImplementation(async (url) => {
    const body = files[url]
    if (body === undefined) throw new Error(`404 ${url}`)
    return body
  })
}

/** The v1 item `update` fetches as the three-way merge base. */
function serveBaseItem(): void {
  fetchJsonMock.mockResolvedValue({
    schemaVersion: 2,
    name: 'card',
    type: 'component',
    description: 'Card',
    version: '1.0.0',
    files: [{ url: baseUrl('card.tsx') }, { url: baseUrl('card.module.css') }],
    dependencies: [],
    tags: [],
  })
}

describe('update', () => {
  let dir: string
  const tsx = () => join(dir, 'components', 'card', 'card.tsx')
  const css = () => join(dir, 'components', 'card', 'card.module.css')

  async function install(tsxBody: string, cssBody: string): Promise<void> {
    await mkdir(join(dir, 'components', 'card'), { recursive: true })
    await writeFile(tsx(), tsxBody, 'utf8')
    await writeFile(css(), cssBody, 'utf8')
    const lock = updateLockEntry(createLock(), 'card', {
      registry: BASE,
      version: '1.0.0',
      installedAt: '2026-12-01',
      files: {
        'components/card/card.tsx': sha256(tsxBody),
        'components/card/card.module.css': sha256(cssBody),
      },
    })
    await writeLock(lock, dir)
  }

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cascivo-update-'))
    process.exitCode = 0
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchRegistryMock.mockResolvedValue(registryWith('2.0.0'))
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    fetchJsonMock.mockReset()
    fetchTextMock.mockReset()
    fetchRegistryMock.mockReset()
    process.exitCode = 0
    await rm(dir, { recursive: true, force: true })
  })

  it('three-way: refreshes the lock hashes of written files and bumps the version', async () => {
    await install('tsx v1\n', 'css v1\n')
    serveBaseItem()
    serveFiles({
      [baseUrl('card.tsx')]: 'tsx v1\n',
      [baseUrl('card.module.css')]: 'css v1\n',
      [upstreamUrl('card.tsx')]: 'tsx v2\n',
      [upstreamUrl('card.module.css')]: 'css v2\n',
    })

    await update('card', config, { yes: true, cwd: dir })

    expect(console.warn).not.toHaveBeenCalled() // the merge path ran, not the two-way fallback
    expect(await readFile(tsx(), 'utf8')).toBe('tsx v2\n')
    const entry = (await readLock(dir))?.items['card']
    expect(entry?.version).toBe('2.0.0')
    expect(entry?.files).toEqual({
      'components/card/card.tsx': sha256('tsx v2\n'),
      'components/card/card.module.css': sha256('css v2\n'),
    })
    expect(entry?.conflicted).toBeUndefined()
  })

  it('three-way --yes: keeps the old version and hash when a conflicted file is skipped', async () => {
    // tsx: local and upstream both changed the same line → conflict, skipped.
    // css: only upstream changed → clean, written.
    await install('tsx local\n', 'css v1\n')
    const lockedTsxHash = sha256('tsx v1\n')
    const before = await readLock(dir)
    await writeLock(
      updateLockEntry(before!, 'card', {
        ...before!.items['card']!,
        files: { ...before!.items['card']!.files, 'components/card/card.tsx': lockedTsxHash },
      }),
      dir,
    )
    serveBaseItem()
    serveFiles({
      [baseUrl('card.tsx')]: 'tsx v1\n',
      [baseUrl('card.module.css')]: 'css v1\n',
      [upstreamUrl('card.tsx')]: 'tsx v2\n',
      [upstreamUrl('card.module.css')]: 'css v2\n',
    })

    await update('card', config, { yes: true, cwd: dir })

    expect(await readFile(tsx(), 'utf8')).toBe('tsx local\n')
    expect(await readFile(css(), 'utf8')).toBe('css v2\n')
    const entry = (await readLock(dir))?.items['card']
    expect(entry?.version).toBe('1.0.0')
    expect(entry?.files['components/card/card.tsx']).toBe(lockedTsxHash)
    expect(entry?.files['components/card/card.module.css']).toBe(sha256('css v2\n'))
  })

  it('two-way (base version unavailable): writes the lock with new hashes and version', async () => {
    await install('tsx v1\n', 'css v1\n')
    fetchJsonMock.mockRejectedValue(new Error('404'))
    serveFiles({
      [upstreamUrl('card.tsx')]: 'tsx v2\n',
      [upstreamUrl('card.module.css')]: 'css v2\n',
    })

    await update('card', config, { yes: true, cwd: dir })

    expect(await readFile(tsx(), 'utf8')).toBe('tsx v2\n')
    const entry = (await readLock(dir))?.items['card']
    expect(entry?.version).toBe('2.0.0')
    expect(entry?.registry).toBe(BASE)
    expect(entry?.files).toEqual({
      'components/card/card.tsx': sha256('tsx v2\n'),
      'components/card/card.module.css': sha256('css v2\n'),
    })
  })

  it('two-way (no lock entry): records the component in a new lock', async () => {
    await mkdir(join(dir, 'components', 'card'), { recursive: true })
    await writeFile(tsx(), 'tsx v1\n', 'utf8')
    serveFiles({
      [upstreamUrl('card.tsx')]: 'tsx v2\n',
      [upstreamUrl('card.module.css')]: 'css v2\n',
    })

    await update('card', config, { yes: true, cwd: dir })

    const entry = (await readLock(dir))?.items['card']
    expect(entry?.version).toBe('2.0.0')
    expect(entry?.registry).toBe(BASE)
    expect(entry?.files).toEqual({
      'components/card/card.tsx': sha256('tsx v2\n'),
      'components/card/card.module.css': sha256('css v2\n'),
    })
  })

  it('sets exitCode 1 for an unknown component', async () => {
    await update('nope', config, { yes: true, cwd: dir })
    expect(process.exitCode).toBe(1)
  })

  it('sets exitCode 1 when no component is named', async () => {
    await update(undefined, config, { yes: true, cwd: dir })
    expect(process.exitCode).toBe(1)
  })
})
