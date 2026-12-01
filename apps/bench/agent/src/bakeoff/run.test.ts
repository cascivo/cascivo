import { describe, expect, it } from 'vitest'
import { validity } from '../eval/aggregate.ts'
import { parseEvalRun } from '../eval/results.ts'
import { FakeProvider, type ModelProvider } from './provider.ts'
import { runBakeoff } from './run.ts'

const tasks = [
  { id: 't1', prompt: 'one' },
  { id: 't2', prompt: 'two' },
]
const arms = ['react-tanstack', 'livo']
const fake = (passProb = 0.8) =>
  new FakeProvider({
    seed: 4,
    arms: {
      'react-tanstack': { passProb, costMean: 1 },
      livo: { passProb, costMean: 0.5 },
    },
  })

describe('runBakeoff', () => {
  it('produces a complete, valid, EvalRun-compatible run', async () => {
    const run = await runBakeoff({
      provider: fake(),
      tasks,
      arms,
      models: ['fake-a', 'fake-b'],
      attempts: 3,
      maxUsd: 1000,
      seed: 4,
    })
    expect(run.records).toHaveLength(2 * 2 * 2 * 3)
    expect(validity(run)).toBe('valid')
    expect(parseEvalRun(JSON.parse(JSON.stringify(run)))).toBeTruthy()
    expect(run.budgetExhausted).toBe(false)
    expect(run.spentUsd).toBeCloseTo(
      run.records.reduce((s, r) => s + (r.usage?.costUsd ?? 0), 0),
      5,
    )
    expect(run.records.some((r) => r.status === 'pass')).toBe(true)
  })
  it('is byte-identical for the same inputs', async () => {
    const go = () =>
      runBakeoff({
        provider: fake(),
        tasks,
        arms,
        models: ['fake-a'],
        attempts: 4,
        maxUsd: 100,
        seed: 4,
      })
    expect(JSON.stringify(await go())).toBe(JSON.stringify(await go()))
  })
  it('stops when the budget is spent and says so', async () => {
    const run = await runBakeoff({
      provider: fake(),
      tasks,
      arms,
      models: ['fake-a'],
      attempts: 10,
      maxUsd: 3,
      seed: 4,
    })
    expect(run.budgetExhausted).toBe(true)
    expect(run.records.length).toBeLessThan(2 * 2 * 10)
    expect(run.records.length).toBeGreaterThan(0)
    expect(validity(run)).toBe('incomplete')
    // The check runs before each attempt, so at most one attempt overshoots.
    expect(run.spentUsd).toBeLessThan(3 + 5)
  })
  it('records a throwing provider as an infra-error', async () => {
    const boom: ModelProvider = {
      id: 'boom',
      family: 'fake',
      runAttempt: () => Promise.reject(new Error('network down')),
    }
    const run = await runBakeoff({
      provider: boom,
      tasks,
      arms,
      models: ['m'],
      attempts: 1,
      maxUsd: 10,
      seed: 1,
    })
    expect(run.records.every((r) => r.status === 'infra-error' && r.usage === null)).toBe(true)
    expect(run.records[0]?.detail).toContain('network down')
  })
  it('scores with the injected scorer when the provider has no outcome', async () => {
    const real: ModelProvider = {
      id: 'real',
      family: 'openai-compatible',
      runAttempt: async () => ({
        usage: {
          inputTokens: 1,
          cacheCreationTokens: 0,
          cacheReadTokens: 0,
          outputTokens: 1,
          costUsd: 1,
          durationMs: 1,
          turns: 1,
          failed: false,
        },
      }),
    }
    await expect(
      runBakeoff({ provider: real, tasks, arms, models: ['m'], attempts: 1, maxUsd: 10, seed: 1 }),
    ).rejects.toThrow(/score/)
    const run = await runBakeoff({
      provider: real,
      tasks,
      arms,
      models: ['m'],
      attempts: 1,
      maxUsd: 10,
      seed: 1,
      score: async () => 'fail-types',
    })
    expect(run.records.every((r) => r.status === 'fail-types')).toBe(true)
  })
})
