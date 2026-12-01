import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** `livo` merges the two livo arms: `livo generate` does not exist yet, and its starter is a cascivo React placeholder until the livo MVP's starter replaces it. */
export const SESSION_ARMS = ['livo', 'react-tanstack'] as const
export type SessionArm = (typeof SESSION_ARMS)[number]

export const SESSION_TASKS = [
  'master-detail',
  'optimistic-edit',
  'multi-step-form',
  'backend-notes-api',
] as const
export type SessionTask = (typeof SESSION_TASKS)[number]

const BASE = 'apps/bench/agent/baselines/'

/**
 * Repo-relative starter directories. The backend task uses the same bare TypeScript handler for both
 * arms: it has no UI, so it is stack-neutral by construction and cannot separate the arms.
 */
export const STARTER_PATHS: Record<SessionArm, Record<SessionTask, string>> = {
  livo: {
    'master-detail': `${BASE}livo/starter/`,
    'optimistic-edit': `${BASE}livo/starter/`,
    'multi-step-form': `${BASE}livo/starter/`,
    'backend-notes-api': `${BASE}lang/ts/`,
  },
  'react-tanstack': {
    'master-detail': `${BASE}react-tanstack/`,
    'optimistic-edit': `${BASE}react-tanstack/`,
    'multi-step-form': `${BASE}react-tanstack/`,
    'backend-notes-api': `${BASE}lang/ts/`,
  },
}

export const PLACEHOLDER = '{{N}}'

function checkArm(arm: string): asserts arm is SessionArm {
  if (!(SESSION_ARMS as readonly string[]).includes(arm)) throw new Error(`Unknown arm "${arm}"`)
}
function checkTask(task: string): asserts task is SessionTask {
  if (!(SESSION_TASKS as readonly string[]).includes(task))
    throw new Error(`Unknown task "${task}"`)
}

export function starterPath(arm: string, task: string): string {
  checkArm(arm)
  checkTask(task)
  return STARTER_PATHS[arm][task]
}

export function branchName(arm: string, task: string, n: number | string): string {
  checkArm(arm)
  checkTask(task)
  return `bakeoff/r1/${arm}/${task}/${n}`
}

const TASKS_DIR = fileURLToPath(new URL('../../../tasks-practice/', import.meta.url))
const PROMPTS_DIR = fileURLToPath(new URL('./prompts/', import.meta.url))

export function templateFile(arm: SessionArm, task: SessionTask): string {
  return `${PROMPTS_DIR}${task}.${arm}.md`
}

/** Opening and closing markers of the one arm-specific block; the sync test strips what is between. */
export const GROUNDING_START = '<!-- grounding:start -->'
export const GROUNDING_END = '<!-- grounding:end -->'

function grounding(arm: SessionArm, task: SessionTask, starter: string): string {
  if (task === 'backend-notes-api') {
    // Same text for both arms: the task is plain HTTP, so any stack hint would bias it.
    return `The starter is a bare \`fetch(request)\` handler in \`${starter}worker.ts\`, served by \`${starter}serve.ts\` on \`PORT\` (Node only, in-memory store). Read both files first.`
  }
  if (arm === 'livo') {
    return `The stack is cascivo components driven by signals, with no \`useState\` and no \`useEffect\`. Read \`${starter}AGENTS.md\` first.`
  }
  return `The stack is React 19, TanStack Router and Query, react-hook-form with zod, and shadcn-style components. Read \`${starter}AGENTS.md\` first.`
}

/** The template for one task x arm, with `{{N}}` left for the operator. Pure: no file writes. */
export function buildTemplate(arm: string, task: string): string {
  checkArm(arm)
  checkTask(task)
  const starter = STARTER_PATHS[arm][task]
  const branch = `bakeoff/r1/${arm}/${task}/${PLACEHOLDER}`
  const otherStarter = STARTER_PATHS[arm === 'livo' ? 'react-tanstack' : 'livo']['master-detail']
  const taskText = readFileSync(`${TASKS_DIR}${task}/PROMPT.md`, 'utf8').trim()
  return `You are a builder agent in an exploratory check. Complete the task below on a fresh checkout of branch claude/livo-p0a.

## Setup

1. Run \`git switch -c ${branch}\`.
2. Work only inside \`${starter}\`. Create and edit files nowhere else.

## Task

${taskText}

## Grounding

${GROUNDING_START}

${grounding(arm, task, starter)}

${GROUNDING_END}

## Rules

- Do NOT read, open or list: \`apps/bench/agent/tasks-practice/**\` (the task text is inlined above; its \`EVAL.ts\` files are hidden checks), \`apps/bench/agent/tasks/**\`, anything named \`selftest*\`, any bakeoff test or grader, \`apps/bench/agent/src/bakeoff/**\`, \`docs/proposals/**\`, \`apps/bench/agent/baselines/*/champion-prompt.md\`, \`apps/bench/agent/baselines/*/grounding.json\`, or the other arm's starter \`${otherStarter}\`. Do not search for hidden checks.
- Use no network except for package installs.
- The app must build (\`vite build\` where applicable) and type check (\`tsc --noEmit\`) clean.
- Commit only inside \`${starter}\`.
- Run \`git push -u origin ${branch}\`; on a network error retry up to 4 times. Do not open a pull request.
- When finished, print as the final line one-line JSON: \`{"branch":"${branch}","task":"${task}","arm":"${arm}","attempt":${PLACEHOLDER},"status":"done"}\`. Use \`"gave-up"\` as the status if you could not finish.
`
}

/** The prompt to paste into a session: the stored template with the attempt number filled in. */
export function renderPrompt(arm: string, task: string, n: number): string {
  checkArm(arm)
  checkTask(task)
  if (!Number.isInteger(n) || n < 1)
    throw new Error(`Attempt must be a positive integer, got "${n}"`)
  const file = templateFile(arm, task)
  if (!existsSync(file)) throw new Error(`Missing template ${file}; run build-prompts.ts`)
  return readFileSync(file, 'utf8').split(PLACEHOLDER).join(String(n))
}
