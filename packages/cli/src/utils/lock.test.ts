import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { readLock, writeLock, createLock, updateLockEntry, toLockKey, lockKeyPath } from './lock.js'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(`${tmpdir()}/cascade-lock-`)
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('lock', () => {
  it('returns null when no lock exists', async () => {
    expect(await readLock(dir)).toBeNull()
  })

  it('write + read round-trip', async () => {
    let lock = createLock()
    lock = updateLockEntry(lock, 'button', {
      registry: 'https://cascivo.com/r',
      version: '1.2.0',
      installedAt: '2026-06-12',
      files: { 'src/components/ui/button/button.tsx': 'sha256-abc' },
    })
    await writeLock(lock, dir)
    const read = await readLock(dir)
    expect(read?.items['button']?.version).toBe('1.2.0')
    expect(read?.items['button']?.files['src/components/ui/button/button.tsx']).toBe('sha256-abc')
  })

  it('writes cascivo.lock, not the legacy name', async () => {
    await writeLock(createLock(), dir)
    expect(existsSync(join(dir, 'cascivo.lock'))).toBe(true)
    expect(existsSync(join(dir, 'cascade.lock'))).toBe(false)
  })

  it('reads a legacy cascade.lock and migrates it on the next write', async () => {
    const legacy = { lockVersion: 1, items: { button: { version: '0.9.0' } } }
    await writeFile(join(dir, 'cascade.lock'), JSON.stringify(legacy))

    const read = await readLock(dir)
    expect(read?.items['button']?.version).toBe('0.9.0')

    await writeLock(read!, dir)
    expect(existsSync(join(dir, 'cascivo.lock'))).toBe(true)
    expect(existsSync(join(dir, 'cascade.lock'))).toBe(false)
    expect((await readLock(dir))?.items['button']?.version).toBe('0.9.0')
  })

  it('prefers cascivo.lock when both exist', async () => {
    await writeFile(
      join(dir, 'cascade.lock'),
      JSON.stringify({ lockVersion: 1, items: { a: { version: 'old' } } }),
    )
    await writeFile(
      join(dir, 'cascivo.lock'),
      JSON.stringify({ lockVersion: 1, items: { a: { version: 'new' } } }),
    )
    expect((await readLock(dir))?.items['a']?.version).toBe('new')
  })

  it('writes file keys as cwd-relative POSIX paths, even when given absolute paths', async () => {
    const abs = join(dir, 'src', 'components', 'button', 'button.tsx')
    const lock = updateLockEntry(createLock(), 'button', {
      registry: 'https://cascivo.com',
      version: '1.0.0',
      installedAt: '2026-12-08',
      files: { [abs]: 'sha256-abc' },
    })
    await writeLock(lock, dir)
    const raw: unknown = JSON.parse(await readFile(join(dir, 'cascivo.lock'), 'utf8'))
    expect(raw).toMatchObject({
      items: { button: { files: { 'src/components/button/button.tsx': 'sha256-abc' } } },
    })
  })

  it('reads a legacy absolute key under the cwd as its relative form', async () => {
    const abs = join(dir, 'components', 'button', 'button.tsx')
    await writeFile(
      join(dir, 'cascivo.lock'),
      JSON.stringify({
        lockVersion: 1,
        items: { button: { registry: 'r', version: '1', installedAt: 'd', files: { [abs]: 'h' } } },
      }),
    )
    const read = await readLock(dir)
    expect(read?.items['button']?.files).toEqual({ 'components/button/button.tsx': 'h' })
  })

  it('re-roots a legacy absolute key from another checkout onto the file under the cwd', async () => {
    await mkdir(join(dir, 'components', 'button'), { recursive: true })
    await writeFile(join(dir, 'components', 'button', 'button.tsx'), 'x')
    const elsewhere = '/old/checkout/project/components/button/button.tsx'
    await writeFile(
      join(dir, 'cascivo.lock'),
      JSON.stringify({
        lockVersion: 1,
        items: {
          button: { registry: 'r', version: '1', installedAt: 'd', files: { [elsewhere]: 'h' } },
        },
      }),
    )
    const read = await readLock(dir)
    expect(read?.items['button']?.files).toEqual({ 'components/button/button.tsx': 'h' })
  })

  it('keeps an unrecoverable absolute key outside the cwd unchanged', async () => {
    const elsewhere = '/old/checkout/project/components/gone/gone.tsx'
    await writeFile(
      join(dir, 'cascivo.lock'),
      JSON.stringify({
        lockVersion: 1,
        items: {
          gone: { registry: 'r', version: '1', installedAt: 'd', files: { [elsewhere]: 'h' } },
        },
      }),
    )
    const read = await readLock(dir)
    expect(read?.items['gone']?.files).toEqual({ [elsewhere]: 'h' })
  })

  it('ignores malformed entries instead of trusting the payload shape', async () => {
    await writeFile(
      join(dir, 'cascivo.lock'),
      JSON.stringify({ lockVersion: 1, items: { bad: 42, ok: { version: '1', files: { a: 7 } } } }),
    )
    const read = await readLock(dir)
    expect(Object.keys(read?.items ?? {})).toEqual(['ok'])
    expect(read?.items['ok']?.files).toEqual({})
  })

  it('toLockKey / lockKeyPath round-trip through the cwd', () => {
    const abs = join(dir, 'a', 'b.tsx')
    expect(toLockKey(abs, dir)).toBe('a/b.tsx')
    expect(lockKeyPath('a/b.tsx', dir)).toBe(abs)
  })
})
