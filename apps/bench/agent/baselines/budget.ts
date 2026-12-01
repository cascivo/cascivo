import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * Equal-grounding accounting for the P0 bake-off (PROPOSAL §5, PLAN §5): the baseline gets the same
 * context budget as the livo arm's starter `AGENTS.md`. The livo MVP has no MCP server, so the
 * livo side has no tool tokens. Tokens are
 * estimated as chars/4, the same on both sides, so the comparison is about size and not a
 * tokenizer.
 */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4)

export interface ToolText {
  name: string
  title: string
  description: string
}

const REPO = fileURLToPath(new URL('../../../../', import.meta.url))

/** The text a tool costs the model's context: its name, title and description. */
export const toolTokens = (tool: ToolText): number =>
  estimateTokens(`${tool.name}\n${tool.title}\n${tool.description}`)

export interface Budget {
  agentsMdTokens: number
  toolTokens: number
  tools: number
  total: number
}

/** The livo arm's grounding: its starter `AGENTS.md`; no MCP tools in the MVP (PLAN §5). */
export const LIVO_AGENTS_MD = `${REPO}apps/bench/agent/baselines/livo/starter/AGENTS.md`

export function livoBudget(): Budget {
  const agentsMdTokens = estimateTokens(readFileSync(LIVO_AGENTS_MD, 'utf8'))
  return { agentsMdTokens, toolTokens: 0, tools: 0, total: agentsMdTokens }
}

export interface Grounding {
  contextBudgetTokens: number
  livoSide: { agentsMdTokens: number; toolTokens: number; toolCount: number; total: number }
  baselineSide: { agentsMdTokens: number; toolTokens: number; total: number }
  mcpServers: { name: string; allowedTools: (ToolText & { readOnly: boolean })[] }[]
  allowedTools: string[]
  tolerance: number
}

/** What the baseline costs, from its own AGENTS.md and the tool descriptions in grounding.json. */
export function baselineBudget(agentsMd: string, grounding: Grounding): Budget {
  const tools = grounding.mcpServers.flatMap((s) => s.allowedTools)
  const toolsTokens = tools.reduce((sum, t) => sum + toolTokens(t), 0)
  const agentsMdTokens = estimateTokens(agentsMd)
  return {
    agentsMdTokens,
    toolTokens: toolsTokens,
    tools: tools.length,
    total: agentsMdTokens + toolsTokens,
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(livoBudget()))
