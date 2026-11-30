import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { EvalTask } from '../eval/tasks.ts'
import { LANGUAGE_TASK, PRACTICE_TASKS } from './arms.ts'

/** Every id this loader serves. Order: the practice tasks, then the language check. */
export const BAKEOFF_TASK_IDS: readonly string[] = [...PRACTICE_TASKS, LANGUAGE_TASK]

const TASKS_DIR = fileURLToPath(new URL('../../tasks-practice/', import.meta.url))

/**
 * The practice tasks by default (the language check is a separate comparison, so it is loaded only
 * when named). Same shape as `loadTasks` in `../eval/tasks.ts`; for the backend task `fixturesDir`
 * is unused, since its self-test runs an in-process server.
 */
export function loadPracticeTasks(ids: readonly string[] = PRACTICE_TASKS): EvalTask[] {
  return ids.map((id) => {
    // Checked against the list, not the filesystem, so an id can never walk out of tasks-practice/.
    if (!BAKEOFF_TASK_IDS.includes(id)) throw new Error(`Unknown task "${id}"`)
    const dir = `${TASKS_DIR}${id}/`
    const promptPath = `${dir}PROMPT.md`
    const evalPath = `${dir}EVAL.ts`
    if (!existsSync(promptPath)) throw new Error(`Task "${id}" has no PROMPT.md`)
    if (!existsSync(evalPath)) throw new Error(`Task "${id}" has no EVAL.ts`)
    // The formatter owns the trailing newline; the prompt sent to the agent must not carry it.
    const prompt = readFileSync(promptPath, 'utf8').trim()
    if (prompt === '') throw new Error(`Task "${id}" has an empty PROMPT.md`)
    return { id, prompt, evalPath, fixturesDir: `${dir}fixtures` }
  })
}
