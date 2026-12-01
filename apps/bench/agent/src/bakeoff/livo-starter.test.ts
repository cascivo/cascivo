import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isolatedStarter } from '../../../../../scripts/livo/isolated-starter.mjs'

const ROOT = resolve(import.meta.dirname, '../../../../..')
const STARTER = join(ROOT, 'apps/bench/agent/baselines/livo/starter')

function node(script: string, args: string[] = []) {
  return spawnSync(process.execPath, [join(ROOT, script), ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  })
}

describe('livo starter source', () => {
  it('imports the component stylesheet in main.tsx', () => {
    const main = readFileSync(join(STARTER, 'src/main.tsx'), 'utf8')
    expect(main).toMatch(/^import '@cascivo\/livo\/ui\.css'$/m)
  })
})

// AGENTS.md documents `npm run generate -- tickets ...`; this runs that real script. The script's
// manifest path is six levels up, so the starter is copied to the same depth in a temp tree whose
// `crates` is a link to the real crate and whose workspace manifest lists only livo-cli.
describe('livo starter `npm run generate`', () => {
  it(
    'writes the six resource files and patches routes.ts, leaving the real starter untouched',
    {
      timeout: 180_000,
    },
    () => {
      const before = readdirSync(join(STARTER, 'src')).sort()
      const tree = mkdtempSync(join(tmpdir(), 'livo-generate-'))
      try {
        const app = join(tree, 'apps/bench/agent/baselines/livo/starter')
        mkdirSync(join(app, '..'), { recursive: true })
        cpSync(STARTER, app, { recursive: true, filter: (s) => !s.includes('node_modules') })
        symlinkSync(join(ROOT, 'crates'), join(tree, 'crates'), 'dir')
        writeFileSync(
          join(tree, 'Cargo.toml'),
          '[workspace]\nresolver = "2"\nmembers = ["crates/livo-cli"]\n\n[workspace.package]\nedition = "2024"\nrust-version = "1.85"\n',
        )
        const r = spawnSync(
          'npm',
          [
            'run',
            'generate',
            '--',
            'tickets',
            'title:string',
            'status:enum(open|done)',
            'due:date?',
          ],
          {
            cwd: app,
            encoding: 'utf8',
            env: { ...process.env, CARGO_TARGET_DIR: join(tmpdir(), 'livo-generate-target') },
          },
        )
        expect(r.stderr).toBe('')
        expect(r.status).toBe(0)
        const dir = join(app, 'src/resources/tickets')
        expect(readdirSync(dir).sort()).toEqual([
          'api.ts',
          'detail.tsx',
          'form.tsx',
          'list.tsx',
          'routes.ts',
          'schema.ts',
        ])
        const routes = readFileSync(join(app, 'src/routes.ts'), 'utf8')
        expect(routes).toContain("import { ticketsRoutes } from './resources/tickets/routes'")
        expect(routes).toContain('...ticketsRoutes,')
        expect(readFileSync(join(dir, 'schema.ts'), 'utf8')).toContain(
          "status: z.enum(['open', 'done'])",
        )
      } finally {
        rmSync(tree, { recursive: true, force: true })
      }
      expect(readdirSync(join(STARTER, 'src')).sort()).toEqual(before)
      expect(existsSync(join(STARTER, 'src/resources'))).toBe(false)
    },
  )
})

describe('livo starter tarball', () => {
  it('is vendored', () => {
    expect(existsSync(join(STARTER, 'vendor/cascivo-livo-0.1.0.tgz'))).toBe(true)
  })

  // Builds and packs packages/livo again and compares file contents (not gzip bytes) with the
  // vendored tarball, so source changes cannot ship without re-vendoring.
  it('matches what packages/livo packs to', { timeout: 120_000 }, () => {
    const r = node('scripts/livo/pack-starter.mjs', ['--check'])
    expect(r.stderr, 'run `node scripts/livo/pack-starter.mjs`').toBe('')
    expect(r.status).toBe(0)
  })
})

// The grader's path (install outside the monorepo, vite build, tsc) needs the npm registry, so
// it runs in CI or on demand; locally it says why it did not run.
describe('livo starter in isolation', () => {
  const enabled = process.env['CI'] !== undefined || process.env['LIVO_ISOLATED'] === '1'
  it('installs from the tarball, builds and type-checks', { timeout: 360_000 }, () => {
    if (!enabled) {
      process.stderr.write(
        'SKIPPED isolated starter install: needs the npm registry; set CI or LIVO_ISOLATED=1 to run\n',
      )
      return
    }
    // The stylesheet imported by main.tsx must reach the build output, not just resolve.
    const css = isolatedStarter({
      inspect: (d: string) =>
        readdirSync(join(d, 'assets'))
          .filter((f) => f.endsWith('.css'))
          .map((f) => statSync(join(d, 'assets', f)).size),
    }) as number[]
    expect(css.length).toBeGreaterThan(0)
    expect(css.every((n) => n > 0)).toBe(true)
  })
})
