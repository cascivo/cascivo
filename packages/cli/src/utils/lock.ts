import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

export interface LockEntry {
  registry: string
  version: string
  installedAt: string
  files: Record<string, string>
  conflicted?: true
}

export interface LockFile {
  lockVersion: 1
  items: Record<string, LockEntry>
}

export function sha256(content: string): string {
  return `sha256-${createHash('sha256').update(content).digest('hex')}`
}

const LOCK_FILENAME = 'cascivo.lock'
/** Pre-rename lockfile name — read as a fallback, migrated away on next write. */
const LEGACY_LOCK_FILENAME = 'cascade.lock'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** Relative path from `cwd`, or null when `path` lies outside it. */
function relativeInside(path: string, cwd: string): string | null {
  const rel = relative(resolve(cwd), resolve(path))
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return null
  return rel.split(sep).join('/')
}

/**
 * The lock key for a written file: a cwd-relative POSIX path, so a committed lock keeps
 * working after a clone or a move. A path outside `cwd` has no relative form and stays absolute.
 */
export function toLockKey(path: string, cwd: string = process.cwd()): string {
  if (!isAbsolute(path)) return path.replaceAll('\\', '/')
  return relativeInside(path, cwd) ?? path
}

/** The absolute file path a lock key names. */
export function lockKeyPath(key: string, cwd: string = process.cwd()): string {
  return resolve(cwd, key)
}

/**
 * Normalise a key read from disk. Locks written before keys were relative hold absolute
 * paths of the checkout they were made in. Under `cwd` they become relative; from another
 * checkout (a clone or a move) the longest path suffix that exists under `cwd` is the same
 * file in this project. With no such file the key stays as-is, and drift reports it missing.
 */
function normalizeKey(key: string, cwd: string): string {
  if (!isAbsolute(key)) return key.replaceAll('\\', '/')
  const inside = relativeInside(key, cwd)
  if (inside !== null) return inside
  const segments = key.split(/[\\/]/).filter((s) => s !== '')
  // Start at 1: the whole path joined onto cwd is never the old checkout's file.
  for (let i = 1; i < segments.length; i++) {
    const candidate = segments.slice(i).join('/')
    if (existsSync(join(cwd, candidate))) return candidate
  }
  return key
}

/** Narrow a parsed lock file; malformed entries are dropped instead of trusted. */
function parseLock(raw: unknown, cwd: string): LockFile | null {
  if (!isRecord(raw)) return null
  const items: Record<string, LockEntry> = {}
  const rawItems = isRecord(raw['items']) ? raw['items'] : {}
  for (const [name, value] of Object.entries(rawItems)) {
    if (!isRecord(value)) continue
    const files: Record<string, string> = {}
    const rawFiles = value['files']
    if (isRecord(rawFiles)) {
      for (const [key, hash] of Object.entries(rawFiles)) {
        if (typeof hash === 'string') files[normalizeKey(key, cwd)] = hash
      }
    }
    items[name] = {
      registry: str(value['registry']),
      version: str(value['version']),
      installedAt: str(value['installedAt']),
      files,
      ...(value['conflicted'] === true ? { conflicted: true as const } : {}),
    }
  }
  return { lockVersion: 1, items }
}

export async function readLock(cwd: string = process.cwd()): Promise<LockFile | null> {
  for (const filename of [LOCK_FILENAME, LEGACY_LOCK_FILENAME]) {
    const path = join(cwd, filename)
    if (!existsSync(path)) continue
    try {
      const raw: unknown = JSON.parse(await readFile(path, 'utf8'))
      return parseLock(raw, cwd)
    } catch {
      return null
    }
  }
  return null
}

export async function writeLock(lock: LockFile, cwd: string = process.cwd()): Promise<void> {
  const path = join(cwd, LOCK_FILENAME)
  const items: Record<string, LockEntry> = {}
  for (const [name, entry] of Object.entries(lock.items)) {
    const files: Record<string, string> = {}
    for (const [key, hash] of Object.entries(entry.files)) files[toLockKey(key, cwd)] = hash
    items[name] = { ...entry, files }
  }
  await writeFile(path, `${JSON.stringify({ ...lock, items }, null, 2)}\n`, 'utf8')
  // Migrate away from the legacy name on the first write (read-only commands
  // like --dry-run never touch it).
  const legacyPath = join(cwd, LEGACY_LOCK_FILENAME)
  if (existsSync(legacyPath)) {
    try {
      await unlink(legacyPath)
      console.log('Migrated cascade.lock → cascivo.lock')
    } catch {
      // Leaving the legacy file behind is harmless; cascivo.lock now wins.
    }
  }
}

export function createLock(): LockFile {
  return { lockVersion: 1, items: {} }
}

export function updateLockEntry(lock: LockFile, name: string, entry: LockEntry): LockFile {
  return {
    ...lock,
    items: { ...lock.items, [name]: entry },
  }
}
