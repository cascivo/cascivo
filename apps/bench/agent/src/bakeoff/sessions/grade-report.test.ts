import { describe, expect, it } from 'vitest'
import { GRADE_TASKS } from './grade-config.ts'
import { buildReport, parseCosts, renderMarkdown, reportJson, toAttempts } from './grade-report.ts'
import type { GradeResult } from './grade-run.ts'

function result(
  arm: 'livo' | 'react-tanstack',
  task: (typeof GRADE_TASKS)[number],
  n: number,
  status: GradeResult['status'],
  tampered = false,
): GradeResult {
  return {
    branch: `bakeoff/r1/${arm}/${task}/${n}`,
    arm,
    task,
    n,
    status,
    tampered,
    detail: tampered ? 'tampered: x' : null,
  }
}
function fixture() {
  const results: GradeResult[] = []
  const costs: Record<string, { cost_usd: number; tokens: number }> = {}
  for (const arm of ['livo', 'react-tanstack'] as const)
    for (const task of GRADE_TASKS)
      for (const n of [1, 2, 3]) {
        const r = result(
          arm,
          task,
          n,
          arm === 'livo' && task === 'backend-notes-api' ? 'fail-eval' : 'pass',
        )
        results.push(r)
        costs[r.branch] = { cost_usd: arm === 'livo' ? 0.5 : 1, tokens: 1000 }
      }
  return { results, costs }
}

describe('parseCosts', () => {
  it('accepts a valid map', () =>
    expect(parseCosts({ a: { cost_usd: 0, tokens: 5 } })).toEqual({
      a: { cost_usd: 0, tokens: 5 },
    }))
  it.each([
    [[], /expected an object/],
    [{ a: 1 }, /costs\["a"\]: expected/],
    [{ a: { cost_usd: -1, tokens: 1 } }, /cost_usd/],
    [{ a: { cost_usd: 1, tokens: '1' } }, /tokens/],
    [{ a: { cost_usd: NaN, tokens: 1 } }, /cost_usd/],
  ])('rejects %j', (raw, re) => expect(() => parseCosts(raw)).toThrow(re))
})

describe('toAttempts', () => {
  it('lists every missing branch', () => {
    const { results, costs } = fixture()
    delete costs[results[0]?.branch ?? '']
    delete costs[results[5]?.branch ?? '']
    expect(() => toAttempts(results, costs)).toThrow(/missing cost entries for 2 branch/)
  })
  it('zeroes infra-error cost and counts it a failure', () => {
    const r = result('livo', 'master-detail', 1, 'infra-error')
    expect(toAttempts([r], { [r.branch]: { cost_usd: 9, tokens: 1 } })).toEqual([
      { arm: 'livo', task: 'master-detail', pass: false, cost: 0 },
    ])
  })
})

describe('report', () => {
  it('renders header, tables, criteria and zero-pass notes', () => {
    const { results, costs } = fixture()
    const report = buildReport(results, costs)
    const md = renderMarkdown(report)
    expect(md).toContain(
      'EXPLORATORY: Claude-only, small n (4 tasks x 2 arms x 3 attempts); not a gate',
    )
    expect(md).toContain('## Arm: livo')
    expect(md).toContain('## Arm: react-tanstack')
    expect(md).toContain('| backend-notes-api | 3 | 0 |')
    expect(md).toContain('livo / backend-notes-api: zero passes in 3 attempts')
    expect(md).toContain('PASS')
    expect(report.baseSha).toBeNull()
    expect(typeof report.decision === 'object' && report.decision.criteria[0]?.pass).toBe(true)
    expect(report.notes.join('\n')).not.toMatch(/incomplete|missing attempt/)
    expect(JSON.parse(reportJson(report)).arms).toHaveLength(2)
    expect(reportJson(report)).not.toContain('Infinity')
  })
  it('notes tampering and infra errors and skips decision with one arm', () => {
    const t = result('livo', 'master-detail', 1, 'fail-eval', true)
    const i = result('livo', 'master-detail', 2, 'infra-error')
    const report = buildReport([t, i], {
      [t.branch]: { cost_usd: 1, tokens: 1 },
      [i.branch]: { cost_usd: 1, tokens: 1 },
    })
    expect(report.decision).toBe('incomplete')
    expect(report.notes.join('\n')).toMatch(/TAMPERED/)
    expect(report.notes.join('\n')).toMatch(/infra-error/)
    expect(renderMarkdown(report)).toContain('Not computed')
  })
})

describe('completeness', () => {
  it('warns per arm x task for missing attempts and withholds the decision', () => {
    const { results, costs } = fixture()
    const drop = results.findIndex(
      (r) => r.arm === 'livo' && r.task === 'optimistic-edit' && r.n === 2,
    )
    results.splice(drop, 1)
    const report = buildReport(results, costs)
    expect(report.decision).toBe('incomplete')
    expect(report.notes.join('\n')).toContain('livo / optimistic-edit: missing attempt 2')
    expect(renderMarkdown(report)).toContain('Not computed')
  })
  it('flags duplicates and is incomplete', () => {
    const { results, costs } = fixture()
    const dup = results[0]
    if (dup === undefined) throw new Error('fixture empty')
    const report = buildReport([...results, dup], costs)
    expect(report.decision).toBe('incomplete')
    expect(report.notes.join('\n')).toMatch(/duplicate attempt 1/)
  })
  it('records the base sha', () => {
    const { results, costs } = fixture()
    const report = buildReport(results, costs, { baseSha: 'abc123' })
    expect(report.baseSha).toBe('abc123')
    expect(JSON.parse(reportJson(report)).baseSha).toBe('abc123')
  })
})
