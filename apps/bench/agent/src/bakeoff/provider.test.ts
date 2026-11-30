import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ClaudeCliProvider,
  FakeProvider,
  OpenAICompatibleProvider,
  providerFor,
  resolveInside,
  type AttemptRequest,
} from './provider.ts'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bakeoff-provider-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const req = (over: Partial<AttemptRequest> = {}): AttemptRequest => ({
  task: 'master-detail',
  arm: 'livo',
  model: 'fake-1',
  attempt: 1,
  prompt: 'build it',
  workdir: join(tmpdir(), 'bakeoff-never-created'),
  ...over,
})

describe('FakeProvider', () => {
  const config = {
    seed: 3,
    arms: { livo: { passProb: 0.5, costMean: 0.4 }, never: { passProb: 0, costMean: 1 } },
  }
  it('is deterministic per request, whatever the call order, and writes nothing', async () => {
    const p = new FakeProvider(config)
    const a = await p.runAttempt(req({ attempt: 1 }))
    await p.runAttempt(req({ attempt: 2 }))
    expect(await new FakeProvider(config).runAttempt(req({ attempt: 1 }))).toEqual(a)
    expect(a.usage.costUsd).toBeGreaterThan(0)
    expect(existsSync(req().workdir)).toBe(false)
  })
  it('honours the pass probability', async () => {
    const p = new FakeProvider({
      seed: 1,
      arms: { a: { passProb: 1, costMean: 1 }, b: { passProb: 0, costMean: 1 } },
    })
    expect((await p.runAttempt(req({ arm: 'a' }))).outcome).toBe('pass')
    expect((await p.runAttempt(req({ arm: 'b' }))).outcome).toMatch(/^fail-/)
  })
  it('rejects an arm it has no config for', async () => {
    await expect(new FakeProvider(config).runAttempt(req({ arm: 'zzz' }))).rejects.toThrow(/zzz/)
  })
})

describe('ClaudeCliProvider', () => {
  it('delegates to eval generate rather than reimplementing it', async () => {
    await expect(new ClaudeCliProvider().runAttempt(req())).rejects.toThrow(/use eval generate/)
  })
})

describe('resolveInside', () => {
  it('accepts paths inside the workdir', () => {
    expect(resolveInside(dir, 'a/b.txt')).toBe(join(dir, 'a/b.txt'))
    expect(resolveInside(dir, './x')).toBe(join(dir, 'x'))
  })
  it('rejects escapes, absolute paths and the empty path', () => {
    for (const bad of ['../x', 'a/../../x', '/etc/passwd', '', '..'])
      expect(() => resolveInside(dir, bad)).toThrow(/outside|empty/)
  })
})

type Json = Record<string, unknown>
const completion = (
  message: Json,
  usage: Json | null = { prompt_tokens: 1000, completion_tokens: 200 },
) => new Response(JSON.stringify({ choices: [{ message }], ...(usage === null ? {} : { usage }) }))

const toolCall = (id: string, name: string, args: Json) => ({
  id,
  type: 'function',
  function: { name, arguments: JSON.stringify(args) },
})

function scripted(responses: Response[]) {
  const calls: { url: string; init: RequestInit }[] = []
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} })
    const next = responses.shift()
    if (next === undefined) throw new Error('unexpected extra request')
    return next
  }
  return { fetch, calls }
}

const prices = { 'gpt-test': { inputPerMtok: 2, outputPerMtok: 10 } }
const make = (
  fetch: typeof globalThis.fetch,
  over: Partial<ConstructorParameters<typeof OpenAICompatibleProvider>[0]> = {},
) =>
  new OpenAICompatibleProvider({
    apiKey: 'k',
    baseUrl: 'https://x.test/v1',
    fetch,
    prices,
    ...over,
  })
const oreq = () => req({ model: 'gpt-test', workdir: dir })

describe('OpenAICompatibleProvider', () => {
  it('runs a tool loop, writes inside the workdir and prices the usage', async () => {
    const s = scripted([
      completion({
        role: 'assistant',
        content: null,
        tool_calls: [toolCall('1', 'write_file', { path: 'src/a.txt', content: 'hi' })],
      }),
      completion({
        role: 'assistant',
        content: null,
        tool_calls: [toolCall('2', 'read_file', { path: 'src/a.txt' })],
      }),
      completion({ role: 'assistant', content: 'done' }),
    ])
    const { usage } = await make(s.fetch).runAttempt(oreq())
    expect(readFileSync(join(dir, 'src/a.txt'), 'utf8')).toBe('hi')
    expect(usage.turns).toBe(3)
    expect(usage.inputTokens).toBe(3000)
    expect(usage.outputTokens).toBe(600)
    expect(usage.costUsd).toBeCloseTo((3000 * 2 + 600 * 10) / 1e6, 10)
    expect(usage.failed).toBe(false)
    expect(s.calls[0]?.url).toBe('https://x.test/v1/chat/completions')
    expect(new Headers(s.calls[0]?.init.headers).get('authorization')).toBe('Bearer k')
    const second = JSON.parse(String(s.calls[1]?.init.body)) as {
      messages: { role: string; content: string }[]
    }
    expect(second.messages.at(-1)).toMatchObject({
      role: 'tool',
      content: expect.stringContaining('ok'),
    })
  })
  it('lists a directory', async () => {
    writeFileSync(join(dir, 'f.txt'), 'x')
    const s = scripted([
      completion({
        role: 'assistant',
        content: null,
        tool_calls: [toolCall('1', 'list_dir', { path: '.' })],
      }),
      completion({ role: 'assistant', content: 'done' }),
    ])
    await make(s.fetch).runAttempt(oreq())
    expect(String(s.calls[1]?.init.body)).toContain('f.txt')
  })
  it('refuses a path that escapes the workdir and tells the model', async () => {
    const s = scripted([
      completion({
        role: 'assistant',
        content: null,
        tool_calls: [toolCall('1', 'write_file', { path: '../evil.txt', content: 'x' })],
      }),
      completion({ role: 'assistant', content: 'done' }),
    ])
    await make(s.fetch).runAttempt(oreq())
    expect(existsSync(join(dir, '..', 'evil.txt'))).toBe(false)
    expect(String(s.calls[1]?.init.body)).toMatch(/outside/)
  })
  it('stops at maxTurns and marks the run failed', async () => {
    const loop = () =>
      completion({
        role: 'assistant',
        content: null,
        tool_calls: [toolCall('1', 'list_dir', { path: '.' })],
      })
    const { usage } = await make(scripted([loop(), loop(), loop()]).fetch, {
      maxTurns: 3,
    }).runAttempt(oreq())
    expect(usage.turns).toBe(3)
    expect(usage.failed).toBe(true)
  })
  it('fails clearly on a model without a price, an HTTP error and a malformed body', async () => {
    await expect(
      make(scripted([]).fetch).runAttempt({ ...oreq(), model: 'other' }),
    ).rejects.toThrow(/price/)
    await expect(
      make(scripted([new Response('no', { status: 500 })]).fetch).runAttempt(oreq()),
    ).rejects.toThrow(/500/)
    await expect(
      make(scripted([completion({ role: 'assistant', content: 'x' }, null)]).fetch).runAttempt(
        oreq(),
      ),
    ).rejects.toThrow(/usage/)
    await expect(
      make(scripted([new Response('{"choices":[]}')]).fetch).runAttempt(oreq()),
    ).rejects.toThrow(/choices/)
  })
  it('tolerates malformed tool arguments by reporting them to the model', async () => {
    const bad = { id: '1', type: 'function', function: { name: 'read_file', arguments: '{nope' } }
    const s = scripted([
      completion({ role: 'assistant', content: null, tool_calls: [bad] }),
      completion({ role: 'assistant', content: 'done' }),
    ])
    await make(s.fetch).runAttempt(oreq())
    expect(String(s.calls[1]?.init.body)).toMatch(/arguments/)
  })
})

describe('providerFor', () => {
  const env = { OPENAI_API_KEY: 'k' }
  it('picks by model id prefix', () => {
    expect(providerFor('claude-sonnet-5-5', env).family).toBe('anthropic')
    expect(
      providerFor('gpt-4.1', env, { prices: { 'gpt-4.1': { inputPerMtok: 1, outputPerMtok: 1 } } })
        .family,
    ).toBe('openai-compatible')
    expect(providerFor('fake-model', {}).family).toBe('fake')
  })
  it('names the missing key and rejects unknown models', () => {
    expect(() => providerFor('gpt-4.1', {}, { prices: {} })).toThrow(/OPENAI_API_KEY/)
    expect(() => providerFor('mystery', env)).toThrow(/mystery/)
  })
  it('defaults the base URL and honours OPENAI_BASE_URL', async () => {
    const s = scripted([
      completion({ role: 'assistant', content: 'x' }),
      completion({ role: 'assistant', content: 'x' }),
    ])
    const o = { prices, fetch: s.fetch }
    await providerFor('gpt-test', env, o).runAttempt(oreq())
    await providerFor(
      'gpt-test',
      { ...env, OPENAI_BASE_URL: 'https://proxy.test/v1/' },
      o,
    ).runAttempt(oreq())
    expect(s.calls.map((c) => c.url)).toEqual([
      'https://api.openai.com/v1/chat/completions',
      'https://proxy.test/v1/chat/completions',
    ])
  })
})
