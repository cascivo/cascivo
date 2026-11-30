import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { CASCIVO_SAFE_TOOLS } from '../src/arms.ts'

/**
 * Equal-grounding accounting for the P0 bake-off (PROPOSAL §5): the baseline gets the same
 * context budget as the cascivo/livo arm's `AGENTS.md` plus its MCP tool descriptions. Tokens are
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

/** A string expression made only of literals, `+` and parentheses; anything else fails loudly. */
function literalText(node: ts.Expression): string {
  if (ts.isStringLiteralLike(node)) return node.text
  if (ts.isParenthesizedExpression(node)) return literalText(node.expression)
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken)
    return literalText(node.left) + literalText(node.right)
  throw new Error(`not a literal string: ${node.getText()}`)
}

function parse(path: string): ts.SourceFile {
  return ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2023, true)
}

/** Every `server.registerTool(name, { title, description })` in the cascivo MCP server. */
export function cascivoTools(): ToolText[] {
  const path = `${REPO}packages/mcp/src/server.ts`
  const out: ToolText[] = []
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'registerTool'
    ) {
      const [nameArg, config] = node.arguments
      if (nameArg !== undefined && config !== undefined && ts.isObjectLiteralExpression(config)) {
        const field = (key: string): string => {
          const prop = config.properties.find(
            (p): p is ts.PropertyAssignment =>
              ts.isPropertyAssignment(p) && p.name.getText() === key,
          )
          return prop === undefined ? '' : literalText(prop.initializer)
        }
        out.push({
          name: literalText(nameArg),
          title: field('title'),
          description: field('description'),
        })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(parse(path))
  return out
}

/** The scaffold's `AGENTS.md`, from `agentsMd` in the CLI, with the app name filled in. */
export function cascivoAgentsMd(name = 'my-app'): string {
  const file = parse(`${REPO}packages/cli/src/commands/create.ts`)
  let text: string | undefined
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'agentsMd') {
      const ret = node.body?.statements.find(ts.isReturnStatement)?.expression
      if (ret !== undefined && ts.isNoSubstitutionTemplateLiteral(ret)) text = ret.text
      if (ret !== undefined && ts.isTemplateExpression(ret))
        text = ret.head.text + ret.templateSpans.map((s) => name + s.literal.text).join('')
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  if (text === undefined)
    throw new Error('agentsMd not found in packages/cli/src/commands/create.ts')
  return text
}

export interface Budget {
  agentsMdTokens: number
  toolTokens: number
  tools: number
  total: number
}

export function cascivoBudget(): Budget {
  const safe = new Set<string>(CASCIVO_SAFE_TOOLS)
  const tools = cascivoTools().filter((t) => safe.has(t.name))
  const agentsMdTokens = estimateTokens(cascivoAgentsMd())
  const toolsTokens = tools.reduce((sum, t) => sum + toolTokens(t), 0)
  return {
    agentsMdTokens,
    toolTokens: toolsTokens,
    tools: tools.length,
    total: agentsMdTokens + toolsTokens,
  }
}

export interface Grounding {
  contextBudgetTokens: number
  cascivoSide: { agentsMdTokens: number; toolTokens: number; toolCount: number; total: number }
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

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(cascivoBudget()))
