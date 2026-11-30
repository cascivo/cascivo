/**
 * Model providers for the bake-off. The gate compares arms, not vendors, but P0 needs one
 * non-Anthropic model, and the existing harness is Claude-only (`claude -p`).
 *
 * - FakeProvider: deterministic, no network, no files; what CI and the dry run use.
 * - ClaudeCliProvider: a documented stub. Claude sessions already run through `eval generate`
 *   (src/eval/generate.ts); a second implementation would drift from the published eval.
 * - OpenAICompatibleProvider: a minimal chat-completions tool loop for the third model.
 *   Nothing here is called by a test with a real network: `fetch` is injected.
 */
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  existsSync,
  writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, resolve, sep } from 'node:path'
import type { AttemptStatus } from '../eval/results.ts'
import type { AgentUsage } from '../result.ts'
import { hashSeed, mulberry32, normal } from './stats.ts'

export type ProviderFamily = 'anthropic' | 'openai-compatible' | 'fake'

export interface AttemptRequest {
  task: string
  arm: string
  model: string
  /** 1-based. */
  attempt: number
  prompt: string
  workdir: string
}

export interface AttemptResult {
  usage: AgentUsage
  /**
   * What the attempt scored as. Only the fake provider knows it; a real provider leaves it out
   * and the caller scores the workdir (build, types, hidden EVAL) with `runBakeoff`'s `score`.
   */
  outcome?: AttemptStatus
  detail?: string
}

export interface ModelProvider {
  id: string
  family: ProviderFamily
  runAttempt(req: AttemptRequest): Promise<AttemptResult>
}

export interface FakeArmConfig {
  passProb: number
  /** Mean cost of one attempt in USD. */
  costMean: number
  /** Coefficient of variation of the cost; default 0.3. */
  costCv?: number
  infraProb?: number
}

export interface FakeConfig {
  seed: number
  arms: Record<string, FakeArmConfig>
}

const FAILS: readonly AttemptStatus[] = ['fail-build', 'fail-types', 'fail-eval']

/** The stream depends on the request, not on call order, so a re-run or a resume reproduces it. */
export class FakeProvider implements ModelProvider {
  readonly id = 'fake'
  readonly family = 'fake'
  readonly #config: FakeConfig

  constructor(config: FakeConfig) {
    this.#config = config
  }

  runAttempt(req: AttemptRequest): Promise<AttemptResult> {
    const arm = Object.hasOwn(this.#config.arms, req.arm) ? this.#config.arms[req.arm] : undefined
    if (arm === undefined)
      return Promise.reject(
        new Error(`fake provider has no config for arm ${JSON.stringify(req.arm)}`),
      )
    const rng = mulberry32(hashSeed(this.#config.seed, req.task, req.arm, req.model, req.attempt))
    const infra = rng() < (arm.infraProb ?? 0)
    const pass = rng() < arm.passProb
    const fail = FAILS[Math.floor(rng() * FAILS.length)] ?? 'fail-eval'
    const sigma = Math.sqrt(Math.log(1 + (arm.costCv ?? 0.3) ** 2))
    const costUsd = arm.costMean * Math.exp(sigma * normal(rng) - (sigma * sigma) / 2)
    const turns = 5 + Math.floor(rng() * 20)
    const outcome: AttemptStatus = infra ? 'infra-error' : pass ? 'pass' : fail
    return Promise.resolve({
      outcome,
      usage: {
        inputTokens: Math.round(costUsd * 200_000),
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
        outputTokens: Math.round(costUsd * 20_000),
        costUsd,
        durationMs: turns * 4000,
        turns,
        failed: outcome !== 'pass',
      },
    })
  }
}

export class ClaudeCliProvider implements ModelProvider {
  readonly id = 'claude-cli'
  readonly family = 'anthropic'

  runAttempt(_req: AttemptRequest): Promise<AttemptResult> {
    return Promise.reject(
      new Error(
        'use eval generate: Claude sessions run through src/eval/generate.ts (claude -p), not through the bake-off provider',
      ),
    )
  }
}

// ---- OpenAI-compatible ----------------------------------------------------------------------

export interface ModelPrice {
  /** USD per million tokens. */
  inputPerMtok: number
  outputPerMtok: number
}

export interface OpenAIConfig {
  apiKey: string
  /** Default https://api.openai.com/v1. */
  baseUrl?: string
  fetch?: typeof globalThis.fetch
  prices: Record<string, ModelPrice>
  maxTurns?: number
  system?: string
  now?: () => number
}

const MAX_FILE_BYTES = 200_000

/**
 * The only door from model-chosen paths to the file system. Lexical check first, then the
 * real path of the nearest existing ancestor, so a symlink inside the workdir cannot lead out.
 */
export function resolveInside(workdir: string, rel: string): string {
  if (rel === '') throw new Error('empty path')
  const base = resolve(workdir)
  const full = resolve(base, rel)
  const outside = () => new Error(`path ${JSON.stringify(rel)} is outside the workdir`)
  if (isAbsolute(rel) || (full !== base && !full.startsWith(base + sep))) throw outside()
  let probe = full
  while (!existsSync(probe) && probe !== dirname(probe)) probe = dirname(probe)
  const realBase = existsSync(base) ? realpathSync(base) : base
  const real = existsSync(probe) ? realpathSync(probe) : probe
  if (real !== realBase && !real.startsWith(realBase + sep)) throw outside()
  return full
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function strArg(args: unknown, key: string): string {
  if (!isRecord(args) || typeof args[key] !== 'string')
    throw new Error(`argument ${key} must be a string`)
  return args[key]
}

/** Never throws: a failed tool call is a message the model reads and recovers from. */
function runTool(workdir: string, name: string, rawArgs: string): string {
  try {
    let args: unknown
    try {
      args = JSON.parse(rawArgs)
    } catch {
      return 'error: arguments are not valid JSON'
    }
    if (name === 'read_file') {
      const text = readFileSync(resolveInside(workdir, strArg(args, 'path')), 'utf8')
      return text.length > MAX_FILE_BYTES ? text.slice(0, MAX_FILE_BYTES) : text
    }
    if (name === 'write_file') {
      const content = strArg(args, 'content')
      const target = resolveInside(workdir, strArg(args, 'path'))
      mkdirSync(dirname(target), { recursive: true })
      // The parent now exists, so the real-path check can see through a symlinked directory.
      resolveInside(workdir, strArg(args, 'path'))
      writeFileSync(target, content)
      return `ok: wrote ${Buffer.byteLength(content)} bytes`
    }
    if (name === 'list_dir') {
      const entries = readdirSync(resolveInside(workdir, strArg(args, 'path')), {
        withFileTypes: true,
      })
      return entries.map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join('\n')
    }
    return `error: unknown tool ${name}`
  } catch (e) {
    return `error: ${e instanceof Error ? e.message : String(e)}`
  }
}

const pathProp = { type: 'string', description: 'Path relative to the project directory' }
const TOOLS = [
  {
    name: 'read_file',
    description: 'Read a text file',
    properties: { path: pathProp },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a file',
    properties: { path: pathProp, content: { type: 'string' } },
  },
  { name: 'list_dir', description: 'List a directory', properties: { path: pathProp } },
].map((t) => ({
  type: 'function',
  function: {
    name: t.name,
    description: t.description,
    parameters: { type: 'object', properties: t.properties, required: Object.keys(t.properties) },
  },
}))

interface ToolCall {
  id: string
  name: string
  arguments: string
}

interface Completion {
  content: string | null
  toolCalls: ToolCall[]
  promptTokens: number
  completionTokens: number
}

function count(obj: Record<string, unknown>, key: string): number {
  const v = obj[key]
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
    throw new Error(`chat completion: usage.${key} is not a non-negative number`)
  return v
}

/** The response is another service's JSON: bound as unknown and validated field by field. */
function parseCompletion(raw: unknown): Completion {
  if (!isRecord(raw)) throw new Error('chat completion: body is not an object')
  const choice: unknown = Array.isArray(raw.choices) ? raw.choices[0] : undefined
  if (!isRecord(choice) || !isRecord(choice.message))
    throw new Error('chat completion: choices[0].message is missing')
  const message = choice.message
  if (!isRecord(raw.usage)) throw new Error('chat completion: no usage object')
  const content = message.content
  if (content !== null && content !== undefined && typeof content !== 'string')
    throw new Error('chat completion: message.content is not a string')
  const calls: unknown = message.tool_calls
  if (calls !== undefined && calls !== null && !Array.isArray(calls))
    throw new Error('chat completion: message.tool_calls is not an array')
  const toolCalls = (Array.isArray(calls) ? calls : []).map((c: unknown, i): ToolCall => {
    const fn = isRecord(c) ? c.function : undefined
    if (
      !isRecord(c) ||
      typeof c.id !== 'string' ||
      !isRecord(fn) ||
      typeof fn.name !== 'string' ||
      typeof fn.arguments !== 'string'
    )
      throw new Error(`chat completion: tool_calls[${i}] is malformed`)
    return { id: c.id, name: fn.name, arguments: fn.arguments }
  })
  return {
    content: content ?? null,
    toolCalls,
    promptTokens: count(raw.usage, 'prompt_tokens'),
    completionTokens: count(raw.usage, 'completion_tokens'),
  }
}

type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | {
      role: 'assistant'
      content: string | null
      tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
    }
  | { role: 'tool'; tool_call_id: string; content: string }

const DEFAULT_SYSTEM =
  'You are building a small web app in the current directory. Use the tools to read and write files. Reply without a tool call when you are done.'

export class OpenAICompatibleProvider implements ModelProvider {
  readonly id = 'openai-compatible'
  readonly family = 'openai-compatible'
  readonly #config: OpenAIConfig

  constructor(config: OpenAIConfig) {
    this.#config = config
  }

  async runAttempt(req: AttemptRequest): Promise<AttemptResult> {
    const c = this.#config
    const price = Object.hasOwn(c.prices, req.model) ? c.prices[req.model] : undefined
    if (price === undefined)
      throw new Error(`no price for model ${JSON.stringify(req.model)} in the price table`)
    const doFetch = c.fetch ?? globalThis.fetch
    const base = (c.baseUrl ?? 'https://api.openai.com/v1').replace(/\/+$/, '')
    const now = c.now ?? Date.now
    const maxTurns = c.maxTurns ?? 20
    const started = now()
    const messages: ChatMessage[] = [
      { role: 'system', content: c.system ?? DEFAULT_SYSTEM },
      { role: 'user', content: req.prompt },
    ]
    let input = 0
    let output = 0
    let turns = 0
    let finished = false
    while (turns < maxTurns && !finished) {
      const res = await doFetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${c.apiKey}` },
        body: JSON.stringify({ model: req.model, messages, tools: TOOLS }),
      })
      if (!res.ok) throw new Error(`chat completions failed: HTTP ${res.status}`)
      const parsed = parseCompletion((await res.json()) as unknown)
      turns += 1
      input += parsed.promptTokens
      output += parsed.completionTokens
      if (parsed.toolCalls.length === 0) {
        finished = true
        break
      }
      messages.push({
        role: 'assistant',
        content: parsed.content,
        tool_calls: parsed.toolCalls.map((t) => ({
          id: t.id,
          type: 'function',
          function: { name: t.name, arguments: t.arguments },
        })),
      })
      for (const t of parsed.toolCalls)
        messages.push({
          role: 'tool',
          tool_call_id: t.id,
          content: runTool(req.workdir, t.name, t.arguments),
        })
    }
    return {
      usage: {
        inputTokens: input,
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
        outputTokens: output,
        costUsd: (input * price.inputPerMtok + output * price.outputPerMtok) / 1e6,
        durationMs: now() - started,
        turns,
        failed: !finished,
      },
    }
  }
}

// ---- choosing a provider --------------------------------------------------------------------

/** First matching prefix wins. */
export const MODEL_PREFIXES: readonly (readonly [string, ProviderFamily])[] = [
  ['claude-', 'anthropic'],
  ['fake', 'fake'],
  ['gpt-', 'openai-compatible'],
  ['o1', 'openai-compatible'],
  ['o3', 'openai-compatible'],
  ['o4', 'openai-compatible'],
  ['deepseek-', 'openai-compatible'],
  ['qwen', 'openai-compatible'],
  ['llama', 'openai-compatible'],
  ['mistral', 'openai-compatible'],
]

export interface ProviderForOptions {
  prices?: Record<string, ModelPrice>
  fetch?: typeof globalThis.fetch
  fake?: FakeConfig
}

export function providerFor(
  model: string,
  env: Readonly<Record<string, string | undefined>>,
  opts: ProviderForOptions = {},
): ModelProvider {
  const family = MODEL_PREFIXES.find(([prefix]) => model.startsWith(prefix))?.[1]
  if (family === undefined) throw new Error(`no provider for model ${JSON.stringify(model)}`)
  if (family === 'anthropic') return new ClaudeCliProvider()
  if (family === 'fake') return new FakeProvider(opts.fake ?? { seed: 1, arms: {} })
  const apiKey = env.OPENAI_API_KEY
  if (apiKey === undefined || apiKey === '')
    throw new Error(
      `model ${JSON.stringify(model)} needs OPENAI_API_KEY (and optionally OPENAI_BASE_URL)`,
    )
  return new OpenAICompatibleProvider({
    apiKey,
    ...(env.OPENAI_BASE_URL === undefined || env.OPENAI_BASE_URL === ''
      ? {}
      : { baseUrl: env.OPENAI_BASE_URL }),
    ...(opts.fetch === undefined ? {} : { fetch: opts.fetch }),
    prices: opts.prices ?? {},
  })
}
