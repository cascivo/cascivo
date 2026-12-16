import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { loadRegistry } from './registry.js'
import { EventEmitter } from 'node:events'
import { THEMES } from './cli-args.js'
import { cliPackage, type SpawnFn } from './run-cli.js'
import { createServer, type ServerOptions } from './server.js'

async function connect(options: ServerOptions = {}): Promise<Client> {
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test', version: '0' })
  await Promise.all([createServer(options).connect(serverSide), client.connect(clientSide)])
  return client
}

/** A scripted `npx`: records each call, answers with `close` (or never, when it is omitted). */
function fakeSpawn(close?: number) {
  const calls: { args: readonly string[]; cwd?: string | undefined }[] = []
  const spawn: SpawnFn = (_command, args, options) => {
    calls.push({ args, cwd: options.cwd })
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      kill: () => {
        queueMicrotask(() => child.emit('close', null))
        return true
      },
    })
    queueMicrotask(() => {
      child.stdout.emit('data', 'done\n')
      if (close !== undefined) child.emit('close', close)
    })
    return child
  }
  return { spawn, calls }
}

function textOf(result: Awaited<ReturnType<Client['callTool']>>): string {
  const [first] = result.content as { type: string; text?: string }[]
  return first?.text ?? ''
}

describe('loadRegistry (real registry.json)', () => {
  it('resolves the monorepo registry and includes enriched meta', () => {
    const registry = loadRegistry()
    expect(registry.components.length).toBeGreaterThanOrEqual(20)
    const button = registry.components.find((c) => c.name === 'button')
    expect(button?.meta.props.length).toBeGreaterThan(0)
    expect(button?.meta.accessibility.role).toBe('button')
  })
})

describe('createServer', () => {
  it('builds without throwing and is connectable', () => {
    const server = createServer()
    expect(typeof server.connect).toBe('function')
  })
})

// Every tool's name, description and schema is sent to the model on every turn, so this surface is
// paid for many times per session. Raising the budget should be a decision, not an accident:
// - 2026-10-07: the trim took it from 22.9 KB to 19.8 KB.
// - 2026-10-08: compose_app + list_blocks added 2.2 KB. compose_app replaces create_app, then
//   reading every page's components, then writing every page by hand: far more than 2 KB a turn.
// - 2026-12-02: design_plan + design_check added 1.2 KB (22.5 → 23.7). They replace an agent
//   guessing a page structure and then judging its own render: one check report is ~0.5 KB and
//   names each fix, against a screenshot round trip of several KB.
// - 2026-12-08 (M12): annotations on all 30 tools took it from 23,989 B (budget 24,000) to
//   26,456 B. readOnlyHint/destructiveHint/openWorldHint are what a client reads to decide whether
//   a call needs the user's go-ahead; without them the spec defaults make every tool look
//   destructive. Budget 26,500.
// - 2026-12-08 (M8): get_component `target` (26,595 B). One enum replaces reading the contract
//   guide and guessing a unit's cv-* classes and element events. Budget 26,600.
// - 2026-12-08 (M9): get_guide `section` (26,646 B). A large guide now answers with a 1-2 KB
//   heading index instead of 40-57 KB, so 50 schema bytes save tens of KB per guide read.
//   Budget 26,650.
// - 2026-12-08 (M7): create_theme `scheme` (26,761 B), the only way to get a dark theme from it.
//   Budget 26,800.
// - 2026-12-08 (M13): add_to_project `cwd` (26,850 B), so it can install into a project other
//   than the server's working directory, like the other CLI tools. Budget 26,900.
// - 2026-12-08 (M14): get_variant_matrix `theme` is the shared 12-theme enum instead of a free
//   string (26,944 B), so no tool offers a theme another rejects. Budget 26,950.
// - 2026-12-08 (T1, round-2 merge): the shared theme enum gains `night`, the theme the CLI
//   already ships (26,957 B). Every theme tool now accepts it. Budget 27,000.
// - 2026-12-16 (#377): the shared theme enum gains `graphite` and `graphite-dark` (27,048 B).
//   Budget 27,100.
const TOOL_LIST_BUDGET = 27_100

// M12: clients decide whether to ask before a call from these hints, so every tool states them.
describe('tool annotations', () => {
  const WRITERS = ['add_to_project', 'add_template', 'create_app', 'compose_app', 'deploy_preview']

  it('every tool says whether it is read-only and whether it is destructive', async () => {
    const { tools } = await (await connect()).listTools()
    expect(tools).toHaveLength(30)
    for (const tool of tools) {
      expect(typeof tool.annotations?.readOnlyHint, tool.name).toBe('boolean')
      expect(typeof tool.annotations?.destructiveHint, tool.name).toBe('boolean')
    }
  })

  it('only the tools that write files or publish are not read-only', async () => {
    const { tools } = await (await connect()).listTools()
    const writers = tools.filter((t) => t.annotations?.readOnlyHint === false).map((t) => t.name)
    expect(writers.sort()).toEqual([...WRITERS].sort())
    const byName = new Map(tools.map((t) => [t.name, t.annotations]))
    // `cascivo add` overwrites a component file that is already there.
    expect(byName.get('add_to_project')?.destructiveHint).toBe(true)
    expect(byName.get('deploy_preview')?.openWorldHint).toBe(true)
    expect(byName.get('list_components')?.openWorldHint).toBe(false)
  })
})

describe('token budget', () => {
  it('keeps the tool list within its byte budget', async () => {
    const { tools } = await (await connect()).listTools()
    expect(JSON.stringify(tools).length).toBeLessThanOrEqual(TOOL_LIST_BUDGET)
  })

  it('returns the view grammar once, not three times', async () => {
    const client = await connect()
    const scoped = textOf(
      await client.callTool({ name: 'get_view_grammar', arguments: { components: ['Badge'] } }),
    )
    expect(Object.keys(JSON.parse(scoped))).toEqual(['prompt'])
    expect(scoped.split('Badge(').length - 1).toBe(1)
    const detailed = textOf(
      await client.callTool({
        name: 'get_view_grammar',
        arguments: { components: ['Badge'], detail: true },
      }),
    )
    expect(Object.keys(JSON.parse(detailed))).toEqual(['prompt', 'grammar', 'components'])
  })

  it('serves a compact manifest a fraction of the full one', async () => {
    const client = await connect()
    const full = textOf(
      await client.callTool({ name: 'get_component', arguments: { name: 'data-table' } }),
    )
    const compact = textOf(
      await client.callTool({
        name: 'get_component',
        arguments: { name: 'data-table', compact: true },
      }),
    )
    expect(compact.length).toBeLessThan(full.length / 2)
    const parsed: unknown = JSON.parse(compact)
    expect(parsed).toMatchObject({
      name: 'DataTable',
      props: expect.any(Array),
      example: expect.any(String),
    })
  })
})

describe('validate_view targets', () => {
  const view = { view: { regions: { main: [{ component: 'Drawer' }] } } }

  it('refuses a component <CascivoView> cannot render by default', async () => {
    const result = textOf(
      await (await connect()).callTool({ name: 'validate_view', arguments: { config: view } }),
    )
    expect(JSON.parse(result)).toMatchObject({ valid: false })
  })

  it('accepts it for a view that becomes TSX', async () => {
    const result = textOf(
      await (
        await connect()
      ).callTool({ name: 'validate_view', arguments: { config: view, target: 'tsx' } }),
    )
    expect(JSON.parse(result)).toMatchObject({ valid: true })
  })
})

describe('validate_view props (M3)', () => {
  const validate = async (props: Record<string, unknown>) =>
    JSON.parse(
      textOf(
        await (
          await connect()
        ).callTool({
          name: 'validate_view',
          arguments: { config: { view: { regions: { main: [{ component: 'Button', props }] } } } },
        }),
      ),
    ) as { valid: boolean; errors: { message: string }[]; warnings?: { message: string }[] }

  it("rejects variant:'bogus' and lists the valid values", async () => {
    const result = await validate({ variant: 'bogus' })
    expect(result.valid).toBe(false)
    expect(result.errors[0]?.message).toMatch(/Valid values: .*primary.*secondary/)
  })

  it('accepts an unknown prop with a warning', async () => {
    const result = await validate({ variant: 'primary', bogusProp: 1 })
    expect(result.valid).toBe(true)
    expect(result.warnings?.[0]?.message).toContain('Unknown prop "bogusProp"')
  })
})

// M8: a page written as plain HTML (htmx, elements, Solid) needs the cv-* classes and the custom
// element's attributes and events, not the React props.
describe('get_component target html', () => {
  const call = async (name: string) =>
    (await connect()).callTool({ name: 'get_component', arguments: { name, target: 'html' } })

  it('returns the cv-* contract and the custom element for a loose name', async () => {
    const result = await call('date-picker')
    expect(result.isError).toBeFalsy()
    const out = JSON.parse(textOf(result)) as {
      alias: string
      classes: Record<string, string>
      element?: { tag: string; events: { name: string }[] }
    }
    expect(out.alias).toBe('cv-date-picker')
    expect(Object.values(out.classes).every((c) => c.startsWith('cv-date-picker-'))).toBe(true)
    expect(out.element?.tag).toBe('cv-date-picker')
  })

  it('errors with the valid target when a unit has no HTML contract', async () => {
    const result = await call('line-chart')
    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/LineChart.*target "react"/)
  })
})

// M10: an input outside the valid set is an error that lists the set, never an empty success the
// agent reads as "nothing exists".
describe('invalid inputs error with the valid values', () => {
  const call = async (name: string, args: Record<string, unknown>) =>
    (await connect()).callTool({ name, arguments: args })

  it('get_tokens rejects an unknown group and lists the groups', async () => {
    const result = await call('get_tokens', { group: 'bogus' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/Unknown token group "bogus"\. Valid groups: .*color.*space/)
  })

  it('validate_component refuses an empty call instead of reporting it valid', async () => {
    const result = await call('validate_component', {})
    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/tsx/)
  })

  it('list_templates rejects an unknown category or tag and lists the valid ones', async () => {
    const category = await call('list_templates', { category: 'bogus' })
    expect(category.isError).toBe(true)
    expect(textOf(category)).toMatch(/Valid categories: .*auth/)
    const tag = await call('list_templates', { tag: 'bogus' })
    expect(tag.isError).toBe(true)
    expect(textOf(tag)).toMatch(/Valid tags: .*login/)
  })

  it('get_view_grammar rejects an unknown or unrenderable component', async () => {
    const unknown = await call('get_view_grammar', { components: ['Buton'] })
    expect(unknown.isError).toBe(true)
    expect(textOf(unknown)).toMatch(/Did you mean:.*Button/)
    const drawer = await call('get_view_grammar', { components: ['drawer'] })
    expect(drawer.isError).toBe(true)
    expect(textOf(drawer)).toMatch(/Drawer.*not.*render/)
  })
})

describe('get_guide sections (M9)', () => {
  const guide = async (args: Record<string, unknown>) =>
    (await connect()).callTool({ name: 'get_guide', arguments: args })

  it('returns a heading index, not 57 KB, for a large guide with no section', async () => {
    const result = await guide({ slug: 'tokens' })
    expect(textOf(result).length).toBeLessThan(6_000)
    expect(textOf(result)).toContain('- Canonical names vs aliases')
  })

  it('returns one section by heading', async () => {
    const out = textOf(await guide({ slug: 'tokens', section: 'radius' }))
    expect(out.startsWith('## radius')).toBe(true)
    expect(out).not.toContain('## shadow')
  })

  it('errors on an unknown section and lists the headings', async () => {
    const result = await guide({ slug: 'tokens', section: 'bogus' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/Section "bogus" not found.*radius/s)
  })

  it('returns a small guide whole', async () => {
    const out = textOf(await guide({ slug: 'contract' }))
    expect(out.length).toBeGreaterThan(4_000)
  })
})

describe('create_theme scheme (M7)', () => {
  it('generates a dark scheme', async () => {
    const out = textOf(
      await (
        await connect()
      ).callTool({
        name: 'create_theme',
        arguments: { primary: '#3b82f6', neutral: '#64748b', accent: '#8b5cf6', scheme: 'dark' },
      }),
    )
    expect(out).toContain('color-scheme: dark;')
  })
})

// M13: the CLI is pinned, runs asynchronously with a timeout, and works in a validated `cwd`.
describe('tools that run the CLI', () => {
  const here = import.meta.dirname

  it.each([
    ['add_to_project', { names: ['button'] }, 'add'],
    ['add_template', { name: 'dashboard' }, 'add'],
    ['create_app', { name: 'acme' }, 'create'],
    ['compose_app', { name: 'acme', pages: [{ title: 'Home' }] }, 'create'],
  ])('%s runs the pinned CLI in cwd', async (tool, args, subcommand) => {
    const { spawn, calls } = fakeSpawn(0)
    const result = await (
      await connect({ spawn })
    ).callTool({ name: tool, arguments: { ...args, cwd: here } })
    expect(result.isError).toBeFalsy()
    expect(calls).toHaveLength(1)
    expect(calls[0]?.args.slice(0, 3)).toEqual(['-y', cliPackage(), subcommand])
    expect(cliPackage()).toMatch(/^cascivo@\d+\.\d+\.\d+/)
    expect(calls[0]?.cwd).toBe(here)
  })

  it.each(['relative/dir', '/no/such/dir/xyz'])(
    'refuses cwd %j before running anything',
    async (cwd) => {
      const { spawn, calls } = fakeSpawn(0)
      const result = await (
        await connect({ spawn })
      ).callTool({ name: 'add_to_project', arguments: { names: ['button'], cwd } })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(/cwd/)
      expect(calls).toHaveLength(0)
    },
  )

  it('stops a run that hangs and says it timed out', async () => {
    const { spawn } = fakeSpawn()
    const result = await (
      await connect({ spawn, cliTimeoutMs: 20 })
    ).callTool({ name: 'create_app', arguments: { name: 'acme' } })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/cascivo create timed out/)
  })
})

// M14: create_app/compose_app offered 12 themes while get_variant_matrix answered for 15 (the
// light-dark bundle, the Tailwind bridge and night are not `cascivo create --theme` themes).
describe('one theme list', () => {
  it('every tool schema that takes a theme offers exactly THEMES', async () => {
    const { tools } = await (await connect()).listTools()
    const withTheme = tools.filter((t) => t.inputSchema.properties?.['theme'] !== undefined)
    expect(withTheme.map((t) => t.name).sort()).toEqual([
      'compose_app',
      'create_app',
      'get_variant_matrix',
    ])
    for (const tool of withTheme) {
      const theme = tool.inputSchema.properties?.['theme'] as { enum?: string[] }
      expect(theme.enum, tool.name).toEqual([...THEMES])
    }
  })

  it('get_variant_matrix answers for the same themes', async () => {
    const out = textOf(
      await (
        await connect()
      ).callTool({ name: 'get_variant_matrix', arguments: { summary: true } }),
    )
    expect([...(JSON.parse(out) as { themes: string[] }).themes].sort()).toEqual([...THEMES].sort())
    const accent = JSON.parse(
      textOf(
        await (
          await connect()
        ).callTool({ name: 'get_variant_matrix', arguments: { role: 'accent' } }),
      ),
    ) as { tokens: { byTheme: Record<string, unknown> }[] }
    expect(Object.keys(accent.tokens[0]?.byTheme ?? {}).sort()).toEqual([...THEMES].sort())
  })
})

describe('blueprint tools', () => {
  it('lists every block a blueprint page can render, one line each', async () => {
    const listed = textOf(await (await connect()).callTool({ name: 'list_blocks', arguments: {} }))
    const lines = listed.split('\n')
    expect(lines.length).toBeGreaterThan(10)
    expect(lines.find((l) => l.startsWith('dashboard-overview — '))).toBeDefined()
  })

  it('refuses a block that does not exist before running anything', async () => {
    const result = await (
      await connect()
    ).callTool({
      name: 'compose_app',
      arguments: { name: 'acme', pages: [{ title: 'Charts', block: 'kpi-charts' }] },
    })
    expect(result.isError).toBe(true)
  })
})

describe('discovery tools stay readable by an agent', () => {
  it('list_components {} returns slim rows under 60KB', async () => {
    const out = textOf(await (await connect()).callTool({ name: 'list_components', arguments: {} }))
    expect(out.length).toBeLessThan(60_000)
    const rows = JSON.parse(out) as Record<string, unknown>[]
    expect(rows.length).toBeGreaterThan(200)
    for (const row of rows) {
      expect(
        Object.keys(row).every((k) =>
          ['name', 'category', 'type', 'description', 'aliases'].includes(k),
        ),
      ).toBe(true)
    }
  })

  it('list_components verbose:true returns the full manifests', async () => {
    const out = textOf(
      await (
        await connect()
      ).callTool({
        name: 'list_components',
        arguments: { category: 'inputs', verbose: true },
      }),
    )
    const rows = JSON.parse(out) as { props?: unknown }[]
    expect(rows[0]?.props).toEqual(expect.any(Array))
  })

  it('accepts every registry category, including layout', async () => {
    const result = await (
      await connect()
    ).callTool({
      name: 'list_components',
      arguments: { category: 'layout' },
    })
    expect(result.isError).toBeFalsy()
    expect(JSON.parse(textOf(result))).toHaveLength(27)
  })

  it('search_components "date" is slim, under 5KB, and ranks name matches first', async () => {
    const out = textOf(
      await (await connect()).callTool({ name: 'search_components', arguments: { query: 'date' } }),
    )
    expect(out.length).toBeLessThan(5_000)
    const rows = JSON.parse(out) as { name: string }[]
    expect(rows[0]?.name.toLowerCase()).toMatch(/^date/)
  })

  it('search_components "button" ranks Button before MenuButton', async () => {
    const out = textOf(
      await (
        await connect()
      ).callTool({ name: 'search_components', arguments: { query: 'button' } }),
    )
    const names = (JSON.parse(out) as { name: string }[]).map((r) => r.name)
    expect(names[0]).toBe('Button')
  })

  it('search_components "switch" finds Toggle through its alias', async () => {
    const out = textOf(
      await (
        await connect()
      ).callTool({ name: 'search_components', arguments: { query: 'switch' } }),
    )
    expect((JSON.parse(out) as { name: string }[])[0]?.name).toBe('Toggle')
  })

  it('get_component suggests near names when the name is unknown', async () => {
    const result = await (
      await connect()
    ).callTool({
      name: 'get_component',
      arguments: { name: 'buton' },
    })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/Did you mean.*Button/)
  })

  it('get_tokens summary:true returns the group index, not the tokens', async () => {
    const client = await connect()
    const full = textOf(await client.callTool({ name: 'get_tokens', arguments: {} }))
    const summary = textOf(
      await client.callTool({ name: 'get_tokens', arguments: { summary: true } }),
    )
    expect(summary.length).toBeLessThan(full.length / 5)
    const parsed = JSON.parse(summary) as { groups: Record<string, number> }
    expect(parsed.groups['color']).toBeGreaterThan(0)
  })

  it('get_variant_matrix summary:true returns the role index, not the values', async () => {
    const client = await connect()
    const full = textOf(await client.callTool({ name: 'get_variant_matrix', arguments: {} }))
    const summary = textOf(
      await client.callTool({ name: 'get_variant_matrix', arguments: { summary: true } }),
    )
    expect(summary.length).toBeLessThan(full.length / 5)
    const parsed = JSON.parse(summary) as { themes: string[]; roles: Record<string, number> }
    expect(parsed.themes.length).toBeGreaterThan(1)
    expect(parsed.roles['accent']).toBeGreaterThan(0)
  })

  it('tool descriptions say cascivo, not cascade', async () => {
    const { tools } = await (await connect()).listTools()
    expect(JSON.stringify(tools)).not.toMatch(/\bcascade (component|directory|CLI|token|theme)/)
    expect(JSON.stringify(tools)).not.toMatch(/CASCADE_REGISTRIES/)
  })
})

describe('select_component', () => {
  it('ranks by the registry names an agent uses', async () => {
    const out = textOf(
      await (
        await connect()
      ).callTool({ name: 'select_component', arguments: { need: 'toggle switch' } }),
    )
    expect((JSON.parse(out) as { results: { name: string }[] }).results[0]?.name).toBe('Toggle')
  })
})

// M5/M6: every tool that takes a component name resolves it the same way, and a miss names a few
// close matches instead of the whole registry.
describe('name resolution across tools', () => {
  it.each(['data-table', 'DataTable', 'datatable', 'Table'])(
    'get_context resolves %j to DataTable',
    async (name) => {
      const result = await (await connect()).callTool({ name: 'get_context', arguments: { name } })
      expect(result.isError).toBeFalsy()
      expect((JSON.parse(textOf(result)) as { name: string }).name).toBe('DataTable')
    },
  )

  it('get_context returns the component markdown for a multi-word name', async () => {
    const result = await (
      await connect()
    ).callTool({ name: 'get_context', arguments: { name: 'data-table' } })
    expect((JSON.parse(textOf(result)) as { markdown?: string }).markdown).toEqual(
      expect.any(String),
    )
  })

  it.each(['line-chart', 'LineChart', 'chart/line-chart', 'charts/line-chart'])(
    'get_component resolves %j to LineChart',
    async (name) => {
      const result = await (
        await connect()
      ).callTool({ name: 'get_component', arguments: { name, compact: true } })
      expect(result.isError).toBeFalsy()
      expect((JSON.parse(textOf(result)) as { name: string }).name).toBe('LineChart')
    },
  )

  it.each(['get_component', 'get_context'])(
    '%s not-found is short and suggests close matches',
    async (tool) => {
      const result = await (
        await connect()
      ).callTool({ name: tool, arguments: { name: 'data-tabel' } })
      expect(result.isError).toBe(true)
      const message = textOf(result)
      expect(message.length).toBeLessThan(200)
      expect(message).toMatch(/Did you mean:.*DataTable/)
    },
  )

  it('get_view_grammar resolves loose component names', async () => {
    const out = textOf(
      await (
        await connect()
      ).callTool({ name: 'get_view_grammar', arguments: { components: ['data_table'] } }),
    )
    expect(out).toContain('DataTable(')
  })

  it('scaffold_view resolves explicit component names', async () => {
    const result = await (
      await connect()
    ).callTool({
      name: 'scaffold_view',
      arguments: { description: 'x', components: ['data-table', 'button'] },
    })
    const parsed = JSON.parse(textOf(result)) as {
      valid: boolean
      config: { view: { regions: { main: { component: string }[] } } }
    }
    expect(parsed.valid).toBe(true)
    expect(parsed.config.view.regions.main.map((n) => n.component)).toEqual(['DataTable', 'Button'])
  })
})

describe('scaffold_view', () => {
  const scaffold = async (description: string) =>
    JSON.parse(
      textOf(
        await (await connect()).callTool({ name: 'scaffold_view', arguments: { description } }),
      ),
    ) as {
      valid: boolean
      config: { view: { regions: { main: { component: string }[] } } }
      hint?: string
    }

  it('scaffolds different views for different pages', async () => {
    const login = await scaffold('a login form')
    const settings = await scaffold('settings page')
    expect(login.valid).toBe(true)
    expect(login.config.view.regions.main.map((n) => n.component)).toContain('Input')
    expect(settings.config.view.regions.main).not.toEqual(login.config.view.regions.main)
  })

  it('returns a hint, not a Badge, when nothing matches', async () => {
    const result = await scaffold('zzz qqq')
    expect(result.config.view.regions.main).toEqual([])
    expect(result.hint).toEqual(expect.any(String))
  })
})

describe('list_components type filter', () => {
  it('accepts every distinct type in registry.json', async () => {
    const client = await connect()
    const types = new Set(loadRegistry().components.map((c) => c.type ?? 'component'))
    expect(types.size).toBeGreaterThan(1)
    for (const type of types) {
      const res = await client.callTool({ name: 'list_components', arguments: { type } })
      expect(res.isError, type).toBeFalsy()
    }
  })
})

describe('docs tool count', () => {
  it('readme.body.md states the number of registered tools', () => {
    const src = readFileSync(new URL('./server.ts', import.meta.url), 'utf8')
    const registered = (src.match(/registerTool\(/g) ?? []).length
    const readme = readFileSync(new URL('../../../readme.body.md', import.meta.url), 'utf8')
    expect(readme).toContain(`— ${registered} tools:`)
  })
})
