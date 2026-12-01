import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  GROUNDING_END,
  GROUNDING_START,
  SESSION_ARMS,
  SESSION_TASKS,
  branchName,
  buildTemplate,
  renderPrompt,
  starterPath,
  templateFile,
} from './kit.ts'

const pairs = SESSION_TASKS.flatMap((task) => SESSION_ARMS.map((arm) => ({ arm, task })))

/** Removes everything that is allowed to differ between the arms of one task. */
function normalise(text: string, arm: string, task: string): string {
  const start = text.indexOf(GROUNDING_START)
  const end = text.indexOf(GROUNDING_END)
  return (text.slice(0, start) + text.slice(end))
    .split(starterPath(arm, task))
    .join('<STARTER>')
    .split(starterPath(arm === 'livo' ? 'react-tanstack' : 'livo', 'master-detail'))
    .join('<OTHER>')
    .split(`bakeoff/r1/${arm}/`)
    .join('bakeoff/r1/<ARM>/')
    .split(`"arm":"${arm}"`)
    .join('"arm":"<ARM>"')
}

describe('templates', () => {
  it.each(pairs)('$task.$arm exists and matches the generator', ({ arm, task }) => {
    expect(existsSync(templateFile(arm, task))).toBe(true)
    expect(readFileSync(templateFile(arm, task), 'utf8')).toBe(buildTemplate(arm, task))
  })

  it.each(SESSION_TASKS)('%s: arms differ only in grounding, starter and branch', (task) => {
    const [a, b] = SESSION_ARMS.map((arm) => normalise(buildTemplate(arm, task), arm, task))
    expect(a).toBe(b)
  })

  it.each(pairs)('$task.$arm carries the frame', ({ arm, task }) => {
    const text = buildTemplate(arm, task)
    const task_md = readFileSync(
      new URL(`../../../tasks-practice/${task}/PROMPT.md`, import.meta.url),
      'utf8',
    ).trim()
    expect(text).toContain(task_md)
    expect(text).toContain(starterPath(arm, task))
    expect(text).toContain(`git switch -c ${branchName(arm, task, '{{N}}')}`)
    expect(text).toContain(`git push -u origin ${branchName(arm, task, '{{N}}')}`)
    const other = starterPath(arm === 'livo' ? 'react-tanstack' : 'livo', 'master-detail')
    for (const forbidden of [
      'EVAL.ts',
      'selftest*',
      'src/bakeoff/**',
      'docs/proposals/**',
      'apps/bench/agent/tasks-practice/**',
      'apps/bench/agent/tasks/**',
      'apps/bench/agent/baselines/*/champion-prompt.md',
      'apps/bench/agent/baselines/*/grounding.json',
      other,
    ]) {
      expect(text).toContain(forbidden)
    }
    expect(text).toContain('"status":"done"')
    expect(text).toContain('"gave-up"')
    expect(text).toContain('"attempt":{{N}}')
  })
})

describe('grounding symmetry', () => {
  const ui = SESSION_TASKS.filter((t) => t !== 'backend-notes-api')
  const block = (arm: string, task: string) => {
    const text = buildTemplate(arm, task)
    return text.slice(
      text.indexOf(GROUNDING_START) + GROUNDING_START.length,
      text.indexOf(GROUNDING_END),
    )
  }
  it.each(ui)(
    '%s: both arms name the stack in one sentence and the same AGENTS.md instruction',
    (task) => {
      for (const arm of SESSION_ARMS) {
        const b = block(arm, task).trim()
        expect(b).toMatch(/^The stack is [^.]+\. Read `[^`]+AGENTS\.md` first\.$/)
        expect(b).toContain(`${starterPath(arm, task)}AGENTS.md`)
        expect(b).not.toContain('CLAUDE.md')
      }
      expect(block('livo', task)).toContain('signals')
      expect(block('react-tanstack', task)).toContain('react-hook-form')
      expect(block('react-tanstack', task)).toContain('zod')
    },
  )
})

describe('renderPrompt', () => {
  it('substitutes every placeholder', () => {
    const text = renderPrompt('livo', 'master-detail', 3)
    expect(text).not.toContain('{{N}}')
    expect(text).toContain('bakeoff/r1/livo/master-detail/3')
    expect(text).toContain('"attempt":3')
  })
  it('rejects unknown input', () => {
    expect(() => renderPrompt('vue', 'master-detail', 1)).toThrow()
    expect(() => renderPrompt('livo', 'nope', 1)).toThrow()
    expect(() => renderPrompt('livo', 'master-detail', 0)).toThrow()
  })
})

describe('paths', () => {
  it('branchName', () => {
    expect(branchName('react-tanstack', 'optimistic-edit', 2)).toBe(
      'bakeoff/r1/react-tanstack/optimistic-edit/2',
    )
    expect(() => branchName('x', 'master-detail', 1)).toThrow()
  })
  it('starterPath', () => {
    expect(starterPath('react-tanstack', 'multi-step-form')).toBe(
      'apps/bench/agent/baselines/react-tanstack/',
    )
    expect(starterPath('livo', 'master-detail')).toBe('apps/bench/agent/baselines/livo/starter/')
    expect(starterPath('livo', 'backend-notes-api')).toBe('apps/bench/agent/baselines/lang/ts/')
    expect(starterPath('react-tanstack', 'backend-notes-api')).toBe(
      'apps/bench/agent/baselines/lang/ts/',
    )
    expect(() => starterPath('livo', 'nope')).toThrow()
  })
})
