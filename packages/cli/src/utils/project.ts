import { existsSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Warn (never fail) when `cwd` has no package.json. `init` and `add` install packages and
 * write paths relative to the project root; run from the wrong directory they used to work
 * silently and leave files and a lockfile nowhere a build would look.
 */
export function warnIfNoPackageJson(cwd: string, command: string): boolean {
  if (existsSync(join(cwd, 'package.json'))) return false
  console.warn(
    `[warn] No package.json in ${cwd}. \`cascivo ${command}\` is meant to run in a project's ` +
      'root: cd there first, or start a project with `npx cascivo create`.',
  )
  return true
}
