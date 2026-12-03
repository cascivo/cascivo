/**
 * `cascivo design skill` — write the `cascivo-design` agent skill into a project.
 *
 * The skill ships inside this package (copied from `skills/cascivo-design` at build), so the
 * version that is installed matches the CLI that checks the page, with no GitHub access.
 */
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { flagValue } from '../utils/args.js'
import { assertInside } from '../utils/fs.js'

const NAME = 'cascivo-design'
const USAGE = 'skill [--dir <skills-dir>] [--force]'

/** The shipped copy (`dist/skills`), else the repository source when running from `src`. */
export function skillSourceDir(): string {
  const here = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    join(here, 'skills', NAME),
    join(here, '../../../../skills', NAME),
    join(here, '../../skills', NAME),
  ]
  const found = candidates.find((dir) => existsSync(join(dir, 'SKILL.md')))
  if (!found) throw new Error(`The ${NAME} skill is missing from this install of cascivo.`)
  return found
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(dir, entry.name)) : [join(dir, entry.name)],
  )
}

export async function designSkill(args: string[]): Promise<void> {
  const dir = flagValue(args, 'dir')
  if (dir === undefined && args.some((a) => a === '--dir' || a === '--dir=')) {
    throw new Error(`Usage: cascivo design ${USAGE}`)
  }
  const force = args.includes('--force')
  const skills = resolve(process.cwd(), dir ?? '.claude/skills')
  const target = join(skills, NAME)
  if (existsSync(target)) {
    if (!force) {
      throw new Error(
        `${relative(process.cwd(), target) || target} already exists. Pass --force to replace it.`,
      )
    }
    // Only the folder this command owns: a stale reference file must not outlive an update.
    rmSync(assertInside(skills, target), { recursive: true, force: true })
  }
  const source = skillSourceDir()
  const written: string[] = []
  for (const file of listFiles(source)) {
    const dest = assertInside(target, join(target, relative(source, file)))
    await mkdir(dirname(dest), { recursive: true })
    await writeFile(dest, await readFile(file))
    written.push(relative(target, dest))
  }
  console.log(`Wrote ${written.length} files to ${relative(process.cwd(), target) || target}`)
  console.log('Needs @cascivo/design and playwright as dev dependencies.')
}
