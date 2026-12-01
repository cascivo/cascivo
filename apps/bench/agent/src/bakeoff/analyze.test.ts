import { describe, expect, it } from 'vitest'
import { buildEvalsJson, validateEvalsJson } from '../eval/publish.ts'
import { FakeProvider } from './provider.ts'
import { analyze, type PreregConfig } from './analyze.ts'
import { PREREG_PARAMS } from './prereg.ts'
import { runBakeoff } from './run.ts'
import { parseBakeoffSection } from './section.ts'

const tasks = ['t1', 't2', 't3'].map((id) => ({ id, prompt: id }))

async function make(
  costs: { base: number; ng: number; livo: number },
  pass = 1,
  extraArms: string[] = [],
  models = ['fake-a'],
) {
  const armsCfg = {
    'react-tanstack': { passProb: pass, costMean: costs.base },
    'livo-no-generate': { passProb: pass, costMean: costs.ng },
    livo: { passProb: pass, costMean: costs.livo },
    'lang-rust': { passProb: pass, costMean: 1.3 },
    'lang-ts': { passProb: pass, costMean: 1 },
  }
  return runBakeoff({
    provider: new FakeProvider({ seed: 8, arms: armsCfg }),
    tasks,
    arms: ['react-tanstack', 'livo-no-generate', 'livo', ...extraArms],
    models,
    attempts: 30,
    maxUsd: 1e6,
    seed: 8,
  })
}
const config: PreregConfig = { models: ['fake-a'], attemptsPerCell: 30, tasks: ['t1', 't2', 't3'] }
/** Small bootstrap for tests that check structure, not the registered numbers. */
const explo = { exploratory: { iters: 200 } }
const SLOW = { timeout: 120_000 }

describe('analyze with the registered parameters', () => {
  it(
    'passes the gate when both livo arms are much cheaper and not less accurate',
    SLOW,
    async () => {
      const s = analyze(await make({ base: 1, ng: 0.6, livo: 0.5 }), config)
      expect(s.gateReasons).toEqual([])
      expect(s.gatePass).toBe(true)
      expect(s.exploratory).toBe(false)
      expect(s.preregistered.iters).toBe(PREREG_PARAMS.iters)
      expect(s.arms.map((a) => a.arm)).toEqual(['livo-no-generate', 'livo'])
      expect(s.arms.every((a) => a.costPass && a.nonInferior && a.signConsistent && a.pass)).toBe(
        true,
      )
      expect(s.language).toBeNull()
      expect(s.pilot?.requiredAttemptsPerCell).toBeGreaterThan(0)
    },
  )
  it('fails the gate when livo-no-generate is not cheaper, even if livo is', SLOW, async () => {
    const s = analyze(await make({ base: 1, ng: 0.95, livo: 0.5 }), config)
    expect(s.gatePass).toBe(false)
    const arms = s.arms
    expect(arms?.find((a) => a.arm === 'livo')?.pass).toBe(true)
    expect(arms?.find((a) => a.arm === 'livo-no-generate')?.pass).toBe(false)
  })
  it('fails non-inferiority when pass@1 collapses', SLOW, async () => {
    const run = await make({ base: 1, ng: 0.5, livo: 0.5 })
    const worse = {
      ...run,
      records: run.records.map((r, i) =>
        r.arm === 'livo' && i % 2 === 0 ? { ...r, status: 'fail-eval' as const } : r,
      ),
    }
    const livo = analyze(worse, config).arms.find((a) => a.arm === 'livo')
    expect(livo?.nonInferior).toBe(false)
    expect(livo?.pass).toBe(false)
  })
  it('is deterministic and JSON round-trips through the validator', SLOW, async () => {
    const run = await make({ base: 1, ng: 0.6, livo: 0.5 })
    const a = JSON.stringify(analyze(run, config))
    expect(JSON.stringify(analyze(run, config))).toBe(a)
    expect(parseBakeoffSection(JSON.parse(a))).toEqual(JSON.parse(a))
  })
})

describe('what the gate refuses', () => {
  const good = () => make({ base: 1, ng: 0.6, livo: 0.5 })
  it('never passes an exploratory run, whatever the numbers', async () => {
    const s = analyze(await good(), config, explo)
    expect(s.exploratory).toBe(true)
    expect(s.gatePass).toBe(false)
    expect(s.preregistered.iters).toBe(200)
    expect(s.arms.every((a) => a.pass)).toBe(true)
  })
  it('names a short cell, a missing model and an unsealed task', async () => {
    const run = await good()
    const short = { ...run, records: run.records.slice(1) }
    const s = analyze(
      short,
      { ...config, models: ['fake-a', 'fake-b'], tasks: ['t1', 't2'] },
      explo,
    )
    const why = s.gateReasons.join('\n')
    expect(why).toMatch(/fake-b is missing/)
    expect(why).toMatch(/has 29 of 30/)
    expect(why).toMatch(/t3 is not in the sealed list/)
    expect(s.gatePass).toBe(false)
  })
  it('throws when a practice task leaks into the results', async () => {
    const run = await good()
    const leaked = {
      ...run,
      records: run.records.map((r, i) => (i === 0 ? { ...r, task: 'master-detail' } : r)),
    }
    expect(() => analyze(leaked, config, explo)).toThrow(/master-detail/)
  })
  it('pools models of different prices: scaling one model changes nothing', async () => {
    const run = await make({ base: 1, ng: 0.6, livo: 0.5 }, 1, [], ['fake-a', 'fake-b'])
    const dear = {
      ...run,
      records: run.records.map((r) =>
        r.model === 'fake-b' && r.usage !== null
          ? { ...r, usage: { ...r.usage, costUsd: r.usage.costUsd * 100 } }
          : r,
      ),
    }
    const two = { ...config, models: ['fake-a', 'fake-b'] }
    const a = analyze(run, two, explo).arms[1]
    const b = analyze(dear, two, explo).arms[1]
    expect(b?.saving.value).toBeCloseTo(a?.saving.value ?? NaN, 9)
    expect(b?.savingPerPass.lo).toBeCloseTo(a?.savingPerPass.lo ?? NaN, 9)
  })
  it('needs every model to be sign-consistent, however good the pooled result', SLOW, async () => {
    const run = await make({ base: 1, ng: 0.3, livo: 0.3 }, 1, [], ['fake-a', 'fake-b', 'fake-c'])
    // On model c both livo arms cost 30% MORE than the baseline; the other two are 70% cheaper.
    const skew = {
      ...run,
      records: run.records.map((r) =>
        r.model === 'fake-c' && r.arm !== 'react-tanstack' && r.usage !== null
          ? { ...r, usage: { ...r.usage, costUsd: (r.usage.costUsd * 1.3) / 0.3 } }
          : r,
      ),
    }
    const s = analyze(skew, { ...config, models: ['fake-a', 'fake-b', 'fake-c'] })
    const livo = s.arms.find((a) => a.arm === 'livo')
    expect(livo?.costPass).toBe(true)
    expect(livo?.nonInferior).toBe(true)
    expect(livo?.perModel.map((m) => m.signOk)).toEqual([true, true, false])
    expect(livo?.signConsistent).toBe(false)
    expect(s.gatePass).toBe(false)
  })
  it('refuses a run the budget cap stopped', async () => {
    const run = { ...(await good()), budgetExhausted: true }
    expect(analyze(run, config, explo).gateReasons.join()).toMatch(/budget/)
  })
  it('refuses a cell with more than 10% infra-errors', async () => {
    const run = await good()
    let n = 0
    const records = run.records.map((r) =>
      r.arm === 'livo' && r.task === 't1' && n++ < 4 ? { ...r, status: 'infra-error' as const } : r,
    )
    expect(analyze({ ...run, records }, config, explo).gateReasons.join()).toMatch(/infra-errors/)
    n = 0
    const three = run.records.map((r) =>
      r.arm === 'livo' && r.task === 't1' && n++ < 3 ? { ...r, status: 'infra-error' as const } : r,
    )
    expect(analyze({ ...run, records: three }, config, explo).gateReasons.join()).not.toMatch(
      /infra-errors/,
    )
  })
  it('fails the cost test for a task the treatment never passes, and reports it', async () => {
    const run = await good()
    const records = run.records.map((r) =>
      r.arm === 'livo' && r.task === 't3' ? { ...r, status: 'fail-eval' as const } : r,
    )
    const livo = analyze({ ...run, records }, config, explo).arms.find((a) => a.arm === 'livo')
    expect(livo?.tasksWithoutPass).toEqual(['fake-a/t3'])
    expect(livo?.costPass).toBe(false)
    expect(livo?.saving.value).toBeNull()
  })
})

describe('analyze: language and pilot', () => {
  it('adds a language block when the language arms ran', async () => {
    const s = analyze(
      await make({ base: 1, ng: 0.6, livo: 0.5 }, 1, ['lang-rust', 'lang-ts']),
      config,
      explo,
    )
    expect(s.language?.fallbackToTs).toBe(true)
    expect(s.language?.costPerPassRatio.value).toBeGreaterThan(1.1)
  })
  it('reports null, not a silent drop, when TypeScript never passes', async () => {
    const run = await make({ base: 1, ng: 0.6, livo: 0.5 }, 1, ['lang-rust', 'lang-ts'])
    const records = run.records.map((r) =>
      r.arm === 'lang-ts' ? { ...r, status: 'fail-eval' as const } : r,
    )
    const l = analyze({ ...run, records }, config, explo).language
    expect(l?.passRatio.value).toBeNull()
    expect(l?.inconclusive).toBe(true)
    expect(l?.fallbackToTs).toBe(false)
  })
  it('estimates the attempts needed from the pilot, per model and arm', async () => {
    const s = analyze(await make({ base: 1, ng: 0.6, livo: 0.5 }), config, explo)
    expect(s.pilot?.requiredAttemptsPerCell).toBeGreaterThan(0)
    expect(s.pilot?.arms.map((a) => `${a.model}/${a.arm}`)).toContain('fake-a/react-tanstack')
    expect(s.pilot?.passB).toBeCloseTo(1, 5)
  })
  it('rejects a malformed section naming the field', () => {
    expect(() => parseBakeoffSection({ models: 'x' })).toThrow(/bakeoff/)
  })
})

describe('evals.json extension', () => {
  it('omits bakeoff by default and validates without it', () => {
    const doc = buildEvalsJson([])
    expect('bakeoff' in doc).toBe(false)
    expect(validateEvalsJson(JSON.parse(JSON.stringify(doc)))).toEqual(doc)
  })
  it('carries an optional bakeoff section that validates', async () => {
    const section = analyze(await make({ base: 1, ng: 0.6, livo: 0.5 }), config, explo)
    const doc = buildEvalsJson([], section)
    expect(doc.schemaVersion).toBe(1)
    const back = validateEvalsJson(JSON.parse(JSON.stringify(doc)))
    expect(back.bakeoff).toEqual(JSON.parse(JSON.stringify(section)))
  })
  it('rejects a corrupt bakeoff key but not an unrelated unknown key', () => {
    const base = { schemaVersion: 1, latest: null, history: [] }
    expect(() => validateEvalsJson({ ...base, bakeoff: { gatePass: 'yes' } })).toThrow(/bakeoff/)
    expect(validateEvalsJson({ ...base, future: 1 })).toMatchObject({ schemaVersion: 1 })
    expect(() => validateEvalsJson({ ...base, schemaVersion: 2 })).toThrow(/schemaVersion/)
  })
})
