import { describe, expect, it } from 'vitest'
import { record } from '../eval/fixtures.ts'
import type { AttemptRecord } from '../eval/results.ts'
import {
  attemptsForPower,
  bootstrapMedianCostPerPass,
  clusterNonInferiority,
  pooledNonInferiority,
  pointSavings,
  savingCIStrata,
  strataOf,
  languageCheck,
  mulberry32,
  nonInferiority,
  normQuantile,
  pilotVariance,
  savingCI,
  simulatePower,
} from './stats.ts'

const rec = (task: string, arm: string, status: AttemptRecord['status'], cost: number) => {
  const base = record()
  return record({
    task,
    arm,
    status,
    usage: base.usage === null ? null : { ...base.usage, costUsd: cost },
  })
}

/** n attempts per task, costs jittered deterministically around `mean`, every k-th failing. */
function cell(arm: string, mean: number, passEvery: number, tasks = ['a', 'b', 'c'], n = 20) {
  const rng = mulberry32(7)
  return tasks.flatMap((t) =>
    Array.from({ length: n }, (_, i) =>
      rec(t, arm, (i + 1) % passEvery === 0 ? 'fail-eval' : 'pass', mean * (0.8 + 0.4 * rng())),
    ),
  )
}

describe('mulberry32 / normQuantile', () => {
  it('is deterministic and in [0, 1)', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    const xs = Array.from({ length: 50 }, () => a())
    expect(xs).toEqual(Array.from({ length: 50 }, () => b()))
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
    expect(mulberry32(43)()).not.toBe(xs[0])
  })
  it('inverts the normal cdf', () => {
    expect(normQuantile(0.95)).toBeCloseTo(1.6449, 3)
    expect(normQuantile(0.975)).toBeCloseTo(1.96, 3)
    expect(normQuantile(0.5)).toBeCloseTo(0, 6)
    expect(normQuantile(0.01)).toBeCloseTo(-2.3263, 3)
  })
})

describe('bootstrapMedianCostPerPass', () => {
  it('uses passing attempts for the median and all spend for cost per pass', () => {
    const records = [
      rec('a', 'x', 'pass', 1),
      rec('a', 'x', 'pass', 2),
      rec('a', 'x', 'pass', 3),
      rec('a', 'x', 'fail-eval', 10),
    ]
    const r = bootstrapMedianCostPerPass(records, { seed: 1, iters: 500 })
    expect(r.median).toBe(2)
    expect(r.perPass.value).toBe(16 / 3)
    expect(r.lo).toBeGreaterThanOrEqual(1)
    expect(r.hi).toBeLessThanOrEqual(3)
    expect(r.passes).toBe(3)
    expect(r.n).toBe(4)
  })
  it('is reproducible per seed', () => {
    const records = cell('x', 1, 4)
    const o = { seed: 9, iters: 300 }
    expect(bootstrapMedianCostPerPass(records, o)).toEqual(bootstrapMedianCostPerPass(records, o))
    expect(bootstrapMedianCostPerPass(records, { ...o, seed: 10 })).not.toEqual(
      bootstrapMedianCostPerPass(records, o),
    )
  })
  it('is NaN with no passing attempt', () => {
    const r = bootstrapMedianCostPerPass([rec('a', 'x', 'fail-build', 1)], { seed: 1, iters: 50 })
    expect(r.median).toBeNaN()
    expect(r.perPass.value).toBe(Infinity)
  })
})

describe('savingCI', () => {
  it('passes a clear 40% saving', () => {
    const r = savingCI(cell('b', 1, 5), cell('t', 0.6, 5), { seed: 1, iters: 1000 })
    expect(r.saving).toBeCloseTo(0.4, 1)
    expect(r.lo).toBeGreaterThan(0.15)
    expect(r.meetsThreshold).toBe(true)
  })
  it('fails when the arms cost the same, and when the CI reaches below 15%', () => {
    expect(
      savingCI(cell('b', 1, 5), cell('t', 1, 5), { seed: 1, iters: 1000 }).meetsThreshold,
    ).toBe(false)
    const near = savingCI(cell('b', 1, 5, ['a'], 8), cell('t', 0.8, 5, ['a'], 8), {
      seed: 2,
      iters: 1000,
    })
    expect(near.lo).toBeLessThan(0.15)
    expect(near.meetsThreshold).toBe(false)
  })
  it('reports the cost-per-pass saving as a secondary', () => {
    const r = savingCI(cell('b', 1, 2), cell('t', 1, 10), { seed: 1, iters: 500 })
    expect(r.perPass.saving).toBeGreaterThan(0.3)
  })
})

describe('nonInferiority', () => {
  it('accepts equal pass rates with enough attempts', () => {
    const r = nonInferiority({ passesT: 800, nT: 1000, passesB: 800, nB: 1000, margin: 0.05 })
    expect(r.diff).toBe(0)
    expect(r.lower).toBeGreaterThan(-0.05)
    expect(r.noninferior).toBe(true)
  })
  it('rejects a clearly lower treatment and an underpowered tie', () => {
    expect(
      nonInferiority({ passesT: 600, nT: 1000, passesB: 800, nB: 1000, margin: 0.05 }).noninferior,
    ).toBe(false)
    expect(
      nonInferiority({ passesT: 8, nT: 10, passesB: 8, nB: 10, margin: 0.1 }).noninferior,
    ).toBe(false)
  })
  it('is a conservative one-sided bound: wider alpha, lower bound closer to zero', () => {
    const o = { passesT: 40, nT: 50, passesB: 40, nB: 50, margin: 0.2 }
    expect(nonInferiority({ ...o, alpha: 0.2 }).lower).toBeGreaterThan(
      nonInferiority({ ...o, alpha: 0.01 }).lower,
    )
  })
  it('does not accept without data', () => {
    expect(nonInferiority({ passesT: 0, nT: 0, passesB: 0, nB: 0, margin: 0.1 }).noninferior).toBe(
      false,
    )
  })
})

describe('power', () => {
  const base = {
    passB: 0.8,
    passT: 0.8,
    margin: 0.1,
    costCv: 0.5,
    trueSaving: 0.3,
    seed: 5,
    sims: 60,
    bootIters: 100,
    tasks: 6,
    models: 1,
    treatmentArms: 1,
    armTaskSd: 0.03,
  }
  it('is deterministic per seed', () => {
    const a = simulatePower({ ...base, nPerArm: 90 })
    expect(a).toEqual(simulatePower({ ...base, nPerArm: 90 }))
  })
  it('grows with attempts and returns the three powers', () => {
    const small = simulatePower({ ...base, nPerArm: 30 })
    const big = simulatePower({ ...base, nPerArm: 600 })
    expect(big.powerBoth).toBeGreaterThan(small.powerBoth)
    expect(big.powerBoth).toBeLessThanOrEqual(big.powerNonInf + 1e-12)
    expect(big.powerBoth).toBeGreaterThan(0.8)
  })
  it('has no cost power when there is no true saving', () => {
    expect(
      simulatePower({ ...base, nPerArm: 300, trueSaving: 0, reportCost: true }).powerCost,
    ).toBeLessThan(0.1)
  })
  it('finds the smallest attempt count per cell reaching the target', { timeout: 60000 }, () => {
    const { nPerArm: _drop, ...p } = { ...base, nPerArm: 0 }
    const r = attemptsForPower(0.8, p, 300)
    expect(r.reached).toBe(true)
    expect(r.nPerArm).toBe(r.attemptsPerCell * 6)
    expect(r.power.seBoth).toBeGreaterThan(0)
    expect(r.power.powerBoth).toBeGreaterThanOrEqual(0.8)
  })
})

describe('pilotVariance', () => {
  it('estimates pass rate, cost CV and between-task sd per arm', () => {
    const records = [...cell('b', 1, 4), ...cell('t', 2, 2)]
    const est = pilotVariance(records)
    expect(est.map((e) => e.arm)).toEqual(['b', 't'])
    expect(est[0]?.model).toBe('claude-sonnet-5-5')
    expect(est[0]?.passRate).toBeCloseTo(0.75, 5)
    expect(est[1]?.passRate).toBeCloseTo(0.5, 5)
    expect(est[0]?.costCv).toBeGreaterThan(0.05)
    expect(est[0]?.costCv).toBeLessThan(0.3)
    expect(est[0]?.taskSd).toBeCloseTo(0, 5)
  })
})

describe('languageCheck', () => {
  it('keeps Rust when it is on par', () => {
    const r = languageCheck(cell('r', 1, 5), cell('t', 1, 5), { seed: 1, iters: 500 })
    expect(r.fallbackToTs).toBe(false)
    expect(r.costPerPassRatio.value).toBeCloseTo(1, 1)
  })
  it('falls back on >10% worse cost per pass', () => {
    const r = languageCheck(cell('r', 1.3, 5), cell('t', 1, 5), { seed: 1, iters: 500 })
    expect(r.fallbackToTs).toBe(true)
    expect(r.reasons.join(' ')).toMatch(/cost per pass/)
  })
  it('falls back on pass@1 below 90% of TypeScript', () => {
    const r = languageCheck(cell('r', 1, 2), cell('t', 1, 10), { seed: 1, iters: 500 })
    expect(r.fallbackToTs).toBe(true)
    expect(r.reasons.join(' ')).toMatch(/pass@1/)
    expect(r.passRatio.lo).toBeLessThan(r.passRatio.value)
  })
})

describe('the gate rules', () => {
  it('meetsThreshold reads the CI lower bound, not the upper', () => {
    const near = savingCI(cell('b', 1, 5, ['a'], 8), cell('t', 0.8, 5, ['a'], 8), {
      seed: 2,
      iters: 1000,
    })
    expect(near.hi).toBeGreaterThanOrEqual(0.15)
    expect(near.lo).toBeLessThan(0.15)
    expect(near.medianMeets).toBe(false)
    expect(near.meetsThreshold).toBe(false)
  })
  it('weights tasks, so an arm cannot win by passing only the cheap one', () => {
    const base = [...cell('b', 1, 100, ['cheap'], 20), ...cell('b', 10, 100, ['dear'], 20)]
    // The treatment passes the dear task never; on the pooled median it would look 90% cheaper.
    const treat = [...cell('t', 0.5, 100, ['cheap'], 20), ...cell('t', 10, 1, ['dear'], 20)]
    const r = savingCI(base, treat, { seed: 1, iters: 300 })
    expect(r.tasksWithoutPass).toEqual(['dear'])
    expect(r.saving).toBe(-Infinity)
    expect(r.meetsThreshold).toBe(false)
  })
  it('uses the geometric mean of per-task ratios', () => {
    const base = [...cell('b', 1, 100, ['x'], 20), ...cell('b', 1, 100, ['y'], 20)]
    const treat = [...cell('t', 0.5, 100, ['x'], 20), ...cell('t', 2, 100, ['y'], 20)]
    expect(savingCI(base, treat, { seed: 1, iters: 200 }).saving).toBeCloseTo(0, 1)
  })
  it('requires cost per pass too: cheap passes but costly failures do not count', () => {
    const base = cell('b', 1, 100)
    const fail = (c: number) => rec('a', 't', 'fail-eval', c)
    const treat = [...cell('t', 0.5, 100), ...Array.from({ length: 120 }, () => fail(2))]
    const r = savingCI(base, treat, { seed: 1, iters: 500 })
    expect(r.medianMeets).toBe(true)
    expect(r.perPass.meets).toBe(false)
    expect(r.meetsThreshold).toBe(false)
  })
  it('reports dropped resamples and fails above the allowed share', () => {
    // Baseline passes once in a task: most resamples have no baseline pass there.
    const base = [
      rec('a', 'b', 'pass', 1),
      ...Array.from({ length: 7 }, () => rec('a', 'b', 'fail-eval', 1)),
    ]
    const treat = Array.from({ length: 8 }, () => rec('a', 't', 'pass', 0.1))
    const r = savingCI(base, treat, { seed: 1, iters: 400 })
    expect(r.droppedShare).toBeGreaterThan(0.01)
    expect(r.meetsThreshold).toBe(false)
  })
  it('counts an infra-error as a failure that costs nothing', () => {
    const r = bootstrapMedianCostPerPass(
      [rec('a', 'x', 'pass', 1), { ...rec('a', 'x', 'infra-error', 9) }],
      { seed: 1, iters: 50 },
    )
    expect(r.perPass.value).toBe(1)
    expect(r.passes).toBe(1)
  })
})

describe('clusterNonInferiority', () => {
  const strata = (rates: number[], n = 20) =>
    rates.map((p) => Array.from({ length: n }, (_, i) => ({ pass: i < p * n, cost: 1 })))
  it('accepts equal arms', () => {
    const r = clusterNonInferiority(
      strata([0.9, 0.9, 0.9, 0.9, 0.9, 0.9]),
      strata([0.9, 0.9, 0.9, 0.9, 0.9, 0.9]),
      { margin: 0.1, iters: 1000, seed: 1 },
    )
    expect(r.noninferior).toBe(true)
  })
  it('is stricter than Newcombe-Wilson when one task carries the whole deficit', () => {
    const b = strata([1, 1, 1, 1, 1, 1], 40)
    const t = strata([1, 1, 1, 1, 1, 0.5], 40)
    const nw = nonInferiority({
      passesT: 5 * 40 + 20,
      nT: 240,
      passesB: 240,
      nB: 240,
      margin: 0.08,
    })
    const cl = clusterNonInferiority(b, t, { margin: 0.08, iters: 2000, seed: 1 })
    expect(cl.lower).toBeLessThan(nw.lower)
  })
  it('is reproducible per seed', () => {
    const b = strata([0.8, 0.7, 0.9])
    const o = { margin: 0.1, iters: 300, seed: 3 }
    expect(clusterNonInferiority(b, b, o)).toEqual(clusterNonInferiority(b, b, o))
  })
})

describe('the real gate rule in the simulation', () => {
  const p = {
    passB: 0.8,
    passT: 0.8,
    margin: 0.1,
    costCv: 0.4,
    trueSaving: 0.3,
    seed: 3,
    sims: 40,
    bootIters: 60,
    tasks: 6,
    armTaskSd: 0.03,
    nPerArm: 180,
  }
  it('is harder with more models and arms to pass at once', () => {
    const one = simulatePower({ ...p, nPerArm: 540, models: 1, treatmentArms: 1 })
    const all = simulatePower({ ...p, nPerArm: 540, models: 3, treatmentArms: 2 })
    expect(all.powerNonInf).toBeLessThanOrEqual(one.powerNonInf)
  })
  it('loses power to a small true deficit', () => {
    const q = { ...p, nPerArm: 300, models: 1, treatmentArms: 1 }
    expect(simulatePower({ ...q, passT: 0.65 }).powerNonInf).toBeLessThan(
      simulatePower(q).powerNonInf,
    )
  })
  it('confirms a located k with more simulations', () => {
    const { nPerArm: _n, ...q } = { ...p, models: 1, treatmentArms: 1 }
    const r = attemptsForPower(0.8, q, 100, { sims: 80, bootIters: 80 })
    expect(r.power.powerBoth).toBeGreaterThanOrEqual(0.8)
  })
  it('marks reached:false when the cap is too low', () => {
    const { nPerArm: _n, ...q } = { ...p, models: 1, treatmentArms: 1 }
    expect(attemptsForPower(0.8, q, 2).reached).toBe(false)
  })
})

describe('languageCheck without TypeScript passes', () => {
  it('is inconclusive, not a silent pass or fail', () => {
    const r = languageCheck(
      cell('r', 1, 5),
      cell('t', 1, 1_000_000).map((x) => ({ ...x, status: 'fail-eval' as const })),
      { seed: 1, iters: 100 },
    )
    expect(r.inconclusive).toBe(true)
    expect(r.fallbackToTs).toBe(false)
    expect(Number.isFinite(r.passRatio.value)).toBe(false)
  })
})

describe('pooled rule pieces', () => {
  const model = (arm: string, mean: number, passEvery: number, scale = 1) =>
    cell(arm, mean * scale, passEvery, ['a', 'b', 'c', 'd'], 12)
  it('pooled cost is scale-free: a model priced 100x gives the same saving', () => {
    const run = (scale: number) => {
      const b = [...model('b', 1, 100), ...model('b', 1, 100, scale)]
      const t = [...model('t', 0.6, 100), ...model('t', 0.6, 100, scale)]
      const strata = (rs: AttemptRecord[], m: number) => strataOf(rs.slice(m * 48, m * 48 + 48))
      return savingCIStrata(
        [...strata(b, 0), ...strata(b, 1)],
        [...strata(t, 0), ...strata(t, 1)],
        { seed: 1, iters: 300 },
        undefined,
        [0, 0, 0, 0, 1, 1, 1, 1],
      )
    }
    const a = run(1)
    const b = run(100)
    expect(b.saving).toBeCloseTo(a.saving, 9)
    expect(b.perPass.lo).toBeCloseTo(a.perPass.lo, 9)
    expect(a.saving).toBeCloseTo(0.4, 1)
  })
  it('a stratum without a treatment pass fails pooled cost and is named', () => {
    const b = strataOf(model('b', 1, 100))
    const t = strataOf(model('t', 0.5, 100)).map((st, i) =>
      i === 2 ? st.map((o) => ({ ...o, pass: false })) : st,
    )
    const r = savingCIStrata(b, t, { seed: 1, iters: 100 }, ['a', 'b', 'c', 'd'])
    expect(r.tasksWithoutPass).toEqual(['c'])
    expect(r.meetsThreshold).toBe(false)
  })
  it('point savings read the observed data', () => {
    const p = pointSavings(strataOf(model('b', 1, 100)), strataOf(model('t', 0.5, 100)))
    expect(p.median).toBeCloseTo(0.5, 1)
    expect(p.perPass).toBeCloseTo(0.5, 1)
  })
  it('pooled non-inferiority: the stratified bound is wider than the joint one only through its draws', () => {
    const mk = (rate: number) =>
      [0, 1, 2].map(() =>
        [0, 1, 2, 3, 4, 5].map(() =>
          Array.from({ length: 20 }, (_, i) => ({ pass: i < rate * 20, cost: 1 })),
        ),
      )
    const o = { margin: 0.1, iters: 1000, seed: 1 }
    for (const mode of ['joint', 'stratified'] as const) {
      expect(pooledNonInferiority(mk(0.8), mk(0.8), { ...o, mode }).noninferior).toBe(true)
      expect(pooledNonInferiority(mk(0.8), mk(0.5), { ...o, mode }).noninferior).toBe(false)
    }
  })
})

describe('type I error of the real rule', () => {
  it('rarely passes when livo is truly worse by exactly the margin', () => {
    const r = simulatePower({
      passB: 0.7,
      passT: 0.6,
      margin: 0.1,
      costCv: 0.4,
      trueSaving: 0.3,
      seed: 11,
      sims: 200,
      bootIters: 150,
      tasks: 6,
      models: 2,
      treatmentArms: 2,
      nPerArm: 6 * 2 * 25,
    })
    expect(r.powerBoth).toBeLessThanOrEqual(0.1)
  })
  it('never passes a livo arm that is costlier', () => {
    const r = simulatePower({
      passB: 0.8,
      passT: 0.8,
      margin: 0.1,
      costCv: 0.4,
      trueSaving: -0.3,
      seed: 12,
      sims: 60,
      bootIters: 100,
      tasks: 6,
      models: 2,
      treatmentArms: 1,
      nPerArm: 6 * 2 * 30,
    })
    expect(r.powerBoth).toBe(0)
  })
})
