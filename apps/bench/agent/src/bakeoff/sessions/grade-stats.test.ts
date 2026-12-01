import { describe, expect, it } from 'vitest'
import { decide, summariseArm, type GradedAttempt } from './grade-stats.ts'

const T = ['master-detail', 'optimistic-edit', 'multi-step-form', 'backend-notes-api']
/** `spec` per task: list of [pass, cost]. */
function make(arm: string, spec: Record<string, [boolean, number][]>): GradedAttempt[] {
  return Object.entries(spec).flatMap(([task, xs]) =>
    xs.map(([pass, cost]) => ({ arm, task, pass, cost })),
  )
}
const all3 = (arm: string, pass: boolean[], cost: number) =>
  make(arm, Object.fromEntries(T.map((t) => [t, pass.map((p): [boolean, number] => [p, cost])])))

describe('summariseArm', () => {
  const xs = make('livo', {
    a: [
      [true, 1],
      [true, 3],
      [false, 2],
    ],
    b: [
      [false, 4],
      [false, 4],
      [true, 2],
    ],
  })
  it('computes points and per-task breakdown', () => {
    const s = summariseArm('livo', xs, 500)
    expect(s.attempts).toBe(6)
    expect(s.passes).toBe(3)
    expect(s.passRate.point).toBeCloseTo(0.5)
    expect(s.costPerPass.point).toBeCloseTo(16 / 3)
    expect(s.medianPassCost.point).toBe(2)
    expect(s.tasks.map((t) => [t.task, t.passes, t.costPerPass])).toEqual([
      ['a', 2, 3],
      ['b', 1, 10],
    ])
    expect(s.tasks[0]?.medianPassCost).toBe(2)
  })
  it('is deterministic and the CI brackets the point', () => {
    const a = summariseArm('livo', xs, 500)
    expect(summariseArm('livo', xs, 500)).toEqual(a)
    expect(a.passRate.lo).toBeLessThanOrEqual(a.passRate.point)
    expect(a.passRate.hi).toBeGreaterThanOrEqual(a.passRate.point)
  })
  it('drops zero-pass resamples and reports Infinity for a task without a pass', () => {
    const s = summariseArm(
      'livo',
      make('livo', {
        a: [
          [false, 1],
          [true, 1],
          [false, 1],
        ],
      }),
      500,
    )
    expect(s.costPerPass.dropped).toBeGreaterThan(0)
    expect(s.costPerPass.iters).toBe(500)
    const z = summariseArm(
      'livo',
      make('livo', {
        a: [
          [false, 1],
          [false, 2],
        ],
      }),
      100,
    )
    expect(z.tasks[0]?.costPerPass).toBe(Infinity)
    expect(z.tasks[0]?.medianPassCost).toBeNaN()
    expect(z.costPerPass.dropped).toBe(100)
    expect(z.costPerPass.lo).toBeNaN()
  })
})

describe('decide', () => {
  const sum = (a: GradedAttempt[], arm: string) => summariseArm(arm, a, 50)
  const base = sum(all3('react-tanstack', [true, true, true], 1), 'react-tanstack')
  it('passes when all three hold', () => {
    const d = decide(sum(all3('livo', [true, true, true], 0.8), 'livo'), base)
    expect(d.criteria.map((c) => c.pass)).toEqual([true, true, true])
    expect(d.verdict).toMatch(/All three/)
  })
  it('flips on saving below 15%', () => {
    const d = decide(sum(all3('livo', [true, true, true], 0.9), 'livo'), base)
    expect(d.criteria.map((c) => c.pass)).toEqual([false, true, true])
    expect(d.verdict).toMatch(/Not met: cost-per-pass/)
  })
  it('flips on task wins (livo cheaper in only 2 of 4)', () => {
    const cheap = (t: string, c: number): GradedAttempt[] => [
      { arm: 'livo', task: t, pass: true, cost: c },
    ]
    const livo = [
      ...cheap(T[0] ?? '', 0.1),
      ...cheap(T[1] ?? '', 0.1),
      ...cheap(T[2] ?? '', 5),
      ...cheap(T[3] ?? '', 5),
    ]
    const b = T.map((t) => ({ arm: 'react-tanstack', task: t, pass: true, cost: 1 }))
    const d = decide(sum(livo, 'livo'), sum(b, 'react-tanstack'))
    expect(d.criteria[1]?.value).toBe(2)
    expect(d.criteria[1]?.pass).toBe(false)
  })
  it('flips on pass rate', () => {
    const d = decide(sum(all3('livo', [true, false, false], 0.1), 'livo'), base)
    expect(d.criteria[2]?.pass).toBe(false)
    expect(d.criteria[2]?.value).toBeCloseTo(-2 / 3)
  })
  it('treats no-pass tasks as losses and baseline no-pass as wins', () => {
    const livo = sum([...make('livo', { a: [[false, 1]], b: [[true, 1]] })], 'livo')
    const bl = sum(make('react-tanstack', { a: [[true, 1]], b: [[false, 1]] }), 'react-tanstack')
    const d = decide(livo, bl)
    expect(d.taskWins.map((w) => [w.task, w.win])).toEqual([
      ['a', false],
      ['b', true],
    ])
  })
})
