import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import {
  baselineBudget,
  cascivoBudget,
  cascivoTools,
  type Grounding,
} from '../../baselines/budget.ts'
import { CASCIVO_SAFE_TOOLS } from '../arms.ts'
import {
  generate,
  parseField,
  patchIndex,
  run,
} from '../../baselines/react-tanstack/scripts/scaffold-crud.mjs'

const BASELINES = fileURLToPath(new URL('../../baselines/', import.meta.url))
const BASE = `${BASELINES}react-tanstack/`
const text = (path: string) => readFileSync(path, 'utf8')
const grounding = JSON.parse(text(`${BASE}grounding.json`)) as Grounding

describe('grounding budget (equal grounding, PROPOSAL §5)', () => {
  it('reads the cascivo side from the real scaffold and MCP server', () => {
    const tools = cascivoTools().filter((t) =>
      (CASCIVO_SAFE_TOOLS as readonly string[]).includes(t.name),
    )
    expect(tools).toHaveLength(CASCIVO_SAFE_TOOLS.length)
    for (const t of tools) expect(t.description, t.name).not.toBe('')
  })

  it('matches within 10% of the cascivo arm: AGENTS.md plus tool descriptions', () => {
    const cascivo = cascivoBudget()
    const baseline = baselineBudget(text(`${BASE}AGENTS.md`), grounding)
    const drift = Math.abs(baseline.total - cascivo.total) / cascivo.total
    expect(drift, `${baseline.total} vs ${cascivo.total} tokens`).toBeLessThanOrEqual(0.1)
    expect(grounding.tolerance).toBe(0.1)
  })

  it('declares the numbers it measured, so a drift in either side is a visible diff', () => {
    const cascivo = cascivoBudget()
    const baseline = baselineBudget(text(`${BASE}AGENTS.md`), grounding)
    expect(grounding.contextBudgetTokens).toBe(cascivo.total)
    expect(grounding.cascivoSide).toMatchObject({
      agentsMdTokens: cascivo.agentsMdTokens,
      toolTokens: cascivo.toolTokens,
      toolCount: cascivo.tools,
      total: cascivo.total,
    })
    expect(grounding.baselineSide).toEqual({
      agentsMdTokens: baseline.agentsMdTokens,
      toolTokens: baseline.toolTokens,
      total: baseline.total,
    })
  })

  it('lists the TanStack llms.txt files for Router and Query', () => {
    const urls = (grounding as unknown as { llmsTxt: { url: string }[] }).llmsTxt.map((l) => l.url)
    expect(urls).toEqual([
      'https://tanstack.com/router/latest/llms.txt',
      'https://tanstack.com/query/latest/llms.txt',
    ])
  })
})

describe('read-only grounding tools', () => {
  const READ_ONLY = [/^mcp__context7__(resolve-library-id|query-docs)$/, /^WebFetch:tanstack\.com$/]

  it('allowlists only Context7 reads and a tanstack.com fetch', () => {
    expect(grounding.allowedTools.length).toBeGreaterThan(0)
    for (const tool of grounding.allowedTools)
      expect(
        READ_ONLY.some((re) => re.test(tool)),
        tool,
      ).toBe(true)
  })

  it('has a description for every allowed MCP tool, each marked read-only', () => {
    const declared = grounding.mcpServers.flatMap((s) =>
      s.allowedTools.map((t) => `mcp__${s.name}__${t.name}`),
    )
    for (const tool of grounding.allowedTools.filter((t) => t.startsWith('mcp__')))
      expect(declared, tool).toContain(tool)
    for (const server of grounding.mcpServers)
      for (const tool of server.allowedTools) {
        expect(tool.readOnly, tool.name).toBe(true)
        expect(tool.description, tool.name).not.toBe('')
      }
  })
})

describe('react-tanstack starter', () => {
  it('pins every dependency to an exact version', () => {
    const pkg = JSON.parse(text(`${BASE}package.json`)) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    const all = { ...pkg.dependencies, ...pkg.devDependencies }
    expect(Object.keys(all).length).toBeGreaterThan(10)
    for (const [name, version] of Object.entries(all))
      expect(version, name).toMatch(/^\d+\.\d+\.\d+$/)
    for (const name of [
      'react',
      '@tanstack/react-router',
      '@tanstack/react-query',
      'react-hook-form',
      'zod',
      '@hookform/resolvers',
    ])
      expect(all[name], name).toBeDefined()
  })

  it('is not a pnpm workspace member and does not collide with an app name', () => {
    const workspace = text(
      fileURLToPath(new URL('../../../../../pnpm-workspace.yaml', import.meta.url)),
    )
    expect(workspace).not.toMatch(/baselines/)
    const pkg = JSON.parse(text(`${BASE}package.json`)) as { name: string }
    expect(pkg.name).toBe('react-tanstack-baseline')
  })
})

describe('champion slots', () => {
  const header = (path: string) => text(path).split(/^---$/m)[0] ?? ''

  it('declare the same tuning budget placeholders in the same header', () => {
    const baseline = header(`${BASELINES}react-tanstack/champion-prompt.md`)
    const livo = header(`${BASELINES}livo/champion-prompt.md`)
    for (const h of [baseline, livo]) {
      expect(h).toContain('TUNING BUDGET')
      expect(h).toContain('{{TUNING_ITERATIONS}}')
      expect(h).toContain('{{TUNING_USD}}')
    }
    expect(baseline).toBe(livo)
  })
})

describe('scaffold-crud', () => {
  const dirs: string[] = []
  afterEach(() => {
    while (dirs.length > 0) rmSync(dirs.pop() ?? '', { recursive: true, force: true })
  })
  const FIELDS = [
    'title:string',
    'owner:email',
    'points:number',
    'done:boolean',
    'status:enum(open|closed)',
    'due:date?',
  ]

  it('is deterministic: the same arguments give byte-identical files', () => {
    expect(generate('tickets', FIELDS)).toEqual(generate('tickets', FIELDS))
  })

  it('writes the api, hooks, schema, form, table and routes for a resource', () => {
    const files = generate('tickets', FIELDS)
    expect(Object.keys(files)).toEqual(
      ['schema.ts', 'api.ts', 'hooks.ts', 'form.tsx', 'table.tsx', 'routes.tsx'].map(
        (f) => `src/resources/tickets/${f}`,
      ),
    )
    const schema = files['src/resources/tickets/schema.ts'] ?? ''
    expect(schema).toContain("title: z.string().min(1, 'Title is required'),")
    expect(schema).toContain("owner: z.email('Enter a valid email'),")
    expect(schema).toContain('points: z.number(')
    expect(schema).toContain("status: z.enum(['open', 'closed']),")
    expect(schema).toContain('due: z.string(),')
    expect(schema).toContain('export type Ticket = z.infer<typeof ticketSchema>')
    expect(files['src/resources/tickets/api.ts']).toContain("const BASE = '/api/tickets'")
    expect(files['src/resources/tickets/hooks.ts']).toContain('export function useCreateTicket()')
    expect(files['src/resources/tickets/form.tsx']).toContain('zodResolver(ticketInputSchema)')
    expect(files['src/resources/tickets/table.tsx']).toContain(
      "aria-label={'Delete ' + String(row.title)}",
    )
    expect(files['src/resources/tickets/routes.tsx']).toContain(
      'export function ticketsRoutes(parent: AnyRoute)',
    )
    for (const [path, contents] of Object.entries(files))
      expect(contents, path).not.toMatch(/__\w+__/)
  })

  it('derives singulars and rejects bad input', () => {
    expect(Object.keys(generate('categories', ['name:string']))[0]).toContain('categories')
    expect(generate('categories', ['name:string'])['src/resources/categories/schema.ts']).toContain(
      'categorySchema',
    )
    expect(() => generate('Tickets', ['a:string'])).toThrow(/bad resource/)
    expect(() => generate('tickets', [])).toThrow(/at least one field/)
    expect(() => generate('tickets', ['a:string', 'a:number'])).toThrow(/duplicate/)
    expect(() => parseField('a:text')).toThrow(/bad field/)
  })

  it('registers routes once and refuses to overwrite', () => {
    const root = mkdtempSync(join(tmpdir(), 'scaffold-'))
    dirs.push(root)
    mkdirSync(join(root, 'src/resources'), { recursive: true })
    const indexPath = join(root, 'src/resources/index.ts')
    writeFileSync(indexPath, text(`${BASE}src/resources/index.ts`))
    const log: string[] = []
    run(['tickets', ...FIELDS, `--out=${root}`], root, (l) => log.push(l))
    const once = text(indexPath)
    expect(once).toContain("import { ticketsRoutes } from './tickets/routes'")
    expect(once).toContain('  ticketsRoutes,\n  // scaffold:routes')
    expect(patchIndex(once, 'tickets')).toBe(once)
    expect(() => run(['tickets', ...FIELDS, `--out=${root}`], root, () => {})).toThrow(/exists/)
    run(['tickets', ...FIELDS, `--out=${root}`, '--force'], root, () => {})
    expect(text(indexPath)).toBe(once)
    expect(log).toHaveLength(6)
  })

  it('writes the same tree through the command line twice', () => {
    const read = () => {
      const root = mkdtempSync(join(tmpdir(), 'scaffold-'))
      dirs.push(root)
      execFileSync('node', [
        `${BASE}scripts/scaffold-crud.mjs`,
        'tickets',
        ...FIELDS,
        `--out=${root}`,
      ])
      return text(join(root, 'src/resources/tickets/form.tsx'))
    }
    expect(read()).toBe(read())
  })

  it('keeps the index markers the scaffolder needs', () => {
    expect(() => patchIndex('export {}', 'tickets')).toThrow(/markers/)
  })
})
