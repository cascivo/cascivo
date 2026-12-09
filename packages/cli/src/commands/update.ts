import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import type { CascadeConfig } from '../utils/config.js'
import { diffLines, hasChanges } from '../utils/diff.js'
import { readFileSafe, resolveOutputPath, writeFileSafe } from '../utils/fs.js'
import { fetchRegistry, fileName, findComponent } from '../utils/registry.js'
import {
  createLock,
  readLock,
  sha256,
  toLockKey,
  updateLockEntry,
  writeLock,
} from '../utils/lock.js'
import type { LockEntry } from '../utils/lock.js'
import { fetchJson, fetchTextRetry } from '../utils/http.js'
import { merge } from '../utils/merge.js'
import { parseItem } from '@cascivo/registry'
import type { RegistryItem } from '@cascivo/registry'

async function confirm(question: string): Promise<boolean> {
  const rl = createInterface({ input: stdin, output: stdout })
  try {
    const answer = (await rl.question(`${question} (y/N): `)).trim().toLowerCase()
    return answer === 'y' || answer === 'yes'
  } finally {
    rl.close()
  }
}

/** The registry base a lock entry records, derived as `add` does. */
function registryBase(registryUrl: string): string {
  return registryUrl.replace(/\/registry\.json$/, '').replace(/\/r$/, '')
}

export async function update(
  name: string | undefined,
  config: CascadeConfig,
  opts: { check?: boolean; yes?: boolean; cwd?: string } = {},
): Promise<void> {
  const cwd = opts.cwd ?? process.cwd()
  if (opts.check) {
    return updateCheck(config, cwd)
  }

  if (!name) {
    console.error('Usage: cascivo update <component>')
    process.exitCode = 1
    return
  }

  const lock = await readLock(cwd)
  const lockEntry = lock?.items[name]

  const registry = await fetchRegistry(config.registry)
  const entry = findComponent(registry, name)
  if (!entry) {
    console.error(`Component "${name}" not found in registry. Run "cascivo list".`)
    process.exitCode = 1
    return
  }

  if (lockEntry) {
    // Three-way merge path
    const lockedVersion = lockEntry.version
    const baseItemUrl = `${lockEntry.registry}/r/${name}@${lockedVersion}.json`

    let baseItem: RegistryItem | null = null
    try {
      baseItem = parseItem(await fetchJson(baseItemUrl), baseItemUrl)
    } catch {
      console.warn(
        `Warning: could not fetch base version ${lockedVersion} from ${baseItemUrl}. Falling back to two-way diff.`,
      )
    }

    if (baseItem) {
      await threeWayUpdate(name, entry, baseItem, config, cwd, opts)
    } else {
      await twoWayUpdate(name, entry, config, cwd, opts)
    }
  } else {
    console.warn(
      `Warning: "${name}" has no lock entry. Falling back to two-way diff update (pre-v11 install).`,
    )
    await twoWayUpdate(name, entry, config, cwd, opts)
  }
}

async function threeWayUpdate(
  name: string,
  upstreamEntry: ReturnType<typeof findComponent>,
  baseItem: RegistryItem,
  config: CascadeConfig,
  cwd: string,
  opts: { yes?: boolean },
): Promise<void> {
  if (!upstreamEntry) return
  const outputName = name.includes('/') ? name.split('/').pop()! : name
  const summaries: { file: string; result: 'clean' | 'conflict' | 'unchanged' }[] = []
  const pending: { dest: string; content: string; conflicts: number }[] = []

  for (const url of upstreamEntry.files) {
    const fname = fileName(url)
    const baseFile = baseItem.files.find((f) => fileName(f.url) === fname)
    const dest = resolveOutputPath(config.outputDir, outputName, fname, cwd)

    const upstream = await fetchTextRetry(url)
    const local = existsSync(dest) ? await readFile(dest, 'utf8') : ''
    const base = baseFile ? await fetchTextRetry(baseFile.url) : ''

    if (base === '' && local === '') {
      summaries.push({ file: fname, result: 'clean' })
      pending.push({ dest, content: upstream, conflicts: 0 })
      continue
    }

    const { text, conflicts } = merge(base, local, upstream)

    if (conflicts > 0) {
      summaries.push({ file: fname, result: 'conflict' })
    } else if (text === local) {
      summaries.push({ file: fname, result: 'unchanged' })
      continue
    } else {
      summaries.push({ file: fname, result: 'clean' })
    }
    pending.push({ dest, content: text, conflicts })
  }

  if (pending.length === 0) {
    console.log(`${name} is already up to date.`)
    return
  }

  for (const s of summaries) {
    const icon = s.result === 'conflict' ? '⚠' : s.result === 'clean' ? '✓' : '·'
    console.log(`  ${icon} ${s.file} (${s.result})`)
  }

  const conflicted = pending.filter((p) => p.conflicts > 0)
  const shouldApply = opts.yes
    ? conflicted.length === 0 // --yes skips items with conflicts
    : await confirm(`\nApply ${pending.length} change(s) to ${name}?`)

  if (shouldApply || opts.yes) {
    const lock = await readLock(cwd)
    const previous = lock?.items[name]
    const files = { ...previous?.files }
    let skipped = 0
    let writtenConflicts = 0

    for (const { dest, content, conflicts } of pending) {
      if (opts.yes && conflicts > 0) {
        console.log(`  skipped (conflicts): ${dest}`)
        skipped++
        continue
      }
      await writeFileSafe(dest, content)
      files[toLockKey(dest, cwd)] = sha256(content)
      if (conflicts > 0) writtenConflicts++
    }

    if (lock && previous) {
      // A skipped file still holds the locked version's content, so the entry keeps that
      // version: the next update merges against the same base instead of a newer one.
      const next: LockEntry = {
        registry: previous.registry,
        version: skipped > 0 ? previous.version : upstreamEntry.version,
        installedAt: previous.installedAt,
        files,
        ...(writtenConflicts > 0 ? { conflicted: true as const } : {}),
      }
      await writeLock(updateLockEntry(lock, name, next), cwd)
    }

    console.log(`Updated ${name}.`)
    if (conflicted.length > 0) {
      console.log(`${conflicted.length} file(s) have conflict markers — resolve them manually.`)
    }
  } else {
    console.log('Aborted. No files changed.')
  }
}

async function twoWayUpdate(
  name: string,
  entry: ReturnType<typeof findComponent>,
  config: CascadeConfig,
  cwd: string,
  opts: { yes?: boolean },
): Promise<void> {
  if (!entry) return
  const pending: { path: string; content: string }[] = []
  const hashes: Record<string, string> = {}

  for (const url of entry.files) {
    let latest: string
    try {
      latest = await fetchTextRetry(url)
    } catch (e) {
      console.error(e instanceof Error ? e.message : String(e))
      process.exitCode = 1
      return
    }
    const dest = resolveOutputPath(config.outputDir, entry.name, fileName(url), cwd)
    hashes[toLockKey(dest, cwd)] = sha256(latest)
    const current = await readFileSafe(dest)

    if (current === null) {
      console.log(`New file: ${dest}`)
      pending.push({ path: dest, content: latest })
    } else if (hasChanges(current, latest)) {
      console.log(`\n--- ${dest}`)
      console.log(diffLines(current, latest).join('\n'))
      pending.push({ path: dest, content: latest })
    }
  }

  if (pending.length === 0) {
    console.log(`${name} is already up to date.`)
    return
  }

  const shouldApply = opts.yes || (await confirm(`\nApply ${pending.length} change(s) to ${name}?`))

  if (shouldApply) {
    for (const { path, content } of pending) {
      await writeFileSafe(path, content)
    }
    // Every file now holds the upstream content, so the entry records the upstream
    // version and hashes; a pre-v11 install gains the entry its next update merges from.
    const lock = (await readLock(cwd)) ?? createLock()
    const previous = lock.items[name]
    await writeLock(
      updateLockEntry(lock, name, {
        registry: previous?.registry ?? registryBase(config.registry),
        version: entry.version,
        installedAt: previous?.installedAt ?? new Date().toISOString().slice(0, 10),
        files: { ...previous?.files, ...hashes },
      }),
      cwd,
    )
    console.log(`Updated ${name}.`)
  } else {
    console.log('Aborted. No files changed.')
  }
}

async function updateCheck(config: CascadeConfig, cwd: string): Promise<void> {
  const lock = await readLock(cwd)
  if (!lock || Object.keys(lock.items).length === 0) {
    console.log('No installed components found in cascivo.lock.')
    return
  }

  const registry = await fetchRegistry(config.registry)
  let outdated = 0

  for (const [name, entry] of Object.entries(lock.items)) {
    const current = findComponent(registry, name)
    if (!current) continue
    // Content hashes are the accurate signal (they change with every source
    // edit); the version compare is the fallback for older registries.
    if (current.fileHashes && Object.keys(current.fileHashes).length > 0) {
      const lockByBase = new Map(
        Object.entries(entry.files).map(([dest, hash]) => [dest.split('/').pop()!, hash]),
      )
      const changed = Object.entries(current.fileHashes).filter(
        ([file, hash]) => lockByBase.get(file) !== hash,
      )
      if (changed.length > 0) {
        console.log(
          `${name}: ${changed.length} file(s) changed upstream (${entry.version} → ${current.version})`,
        )
        outdated++
      }
    } else if (current.version !== entry.version) {
      console.log(`${name}: ${entry.version} → ${current.version}`)
      outdated++
    }
  }

  if (outdated > 0) {
    console.log(`${outdated} component(s) outdated.`)
    process.exitCode = 1
  } else {
    console.log('All components up to date.')
  }
}
