import { describe, expect, it } from 'vitest'
import { LANGUAGE_TASK, PRACTICE_TASKS } from './arms.ts'
import { BAKEOFF_TASK_IDS, loadPracticeTasks } from './tasks.ts'

describe('loadPracticeTasks', () => {
  it('returns the three practice tasks in order by default', () => {
    const tasks = loadPracticeTasks()
    expect(tasks.map((t) => t.id)).toEqual([...PRACTICE_TASKS])
    for (const t of tasks) {
      expect(t.prompt.length).toBeGreaterThan(0)
      expect(t.prompt).toBe(t.prompt.trim())
      expect(t.evalPath).toMatch(/tasks-practice\/[^/]+\/EVAL\.ts$/)
      expect(t.fixturesDir).toMatch(/tasks-practice\/[^/]+\/fixtures$/)
    }
  })

  it('loads the language-check task when it is named, and a subset in the order asked for', () => {
    expect(loadPracticeTasks([LANGUAGE_TASK, 'master-detail']).map((t) => t.id)).toEqual([
      LANGUAGE_TASK,
      'master-detail',
    ])
    expect(BAKEOFF_TASK_IDS).toEqual([...PRACTICE_TASKS, LANGUAGE_TASK])
  })

  it('rejects an unknown id and one that would leave the directory', () => {
    expect(() => loadPracticeTasks(['nope'])).toThrow(/unknown task/i)
    expect(() => loadPracticeTasks(['../tasks/crud-table'])).toThrow(/unknown task/i)
    // The published eval's tasks are not bake-off tasks.
    expect(() => loadPracticeTasks(['crud-table'])).toThrow(/unknown task/i)
  })

  it('keeps every prompt arm-neutral: no design system or library is named', () => {
    const named =
      /cascivo|shadcn|livo|tailwind|radix|tanstack|react|solid|preact|bootstrap|material/i
    for (const t of loadPracticeTasks(BAKEOFF_TASK_IDS)) expect(t.prompt, t.id).not.toMatch(named)
  })

  it('has a hidden EVAL with a default function for every task', async () => {
    for (const t of loadPracticeTasks(BAKEOFF_TASK_IDS)) {
      const mod: unknown = await import(t.evalPath)
      expect(typeof (mod as { default?: unknown }).default, t.id).toBe('function')
    }
  })
})
