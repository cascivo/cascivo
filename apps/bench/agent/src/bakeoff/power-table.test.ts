import { describe, expect, it } from 'vitest'
import {
  buildPowerTable,
  computeTypeI,
  formatPowerTable,
  gridPoints,
  powerRows,
} from './power-table.ts'

const grid = { passB: [0.8], margin: [0.1, 0.15], costCv: [0.5], trueSaving: [0.3], tasks: [6] }
// One model and one arm, few simulations: the structure is under test, not the numbers.
const a = {
  searchSims: 20,
  searchBootIters: 40,
  confirmSims: 30,
  confirmBootIters: 40,
  seed: 2,
  maxPerCell: 60,
  models: 1,
  treatmentArms: 1,
  armTaskSd: 0.03,
}

describe('power table', () => {
  it('has one row per grid point, deterministic by seed', () => {
    const rows = powerRows(grid, a)
    expect(rows).toHaveLength(2)
    expect(rows).toEqual(powerRows(grid, a))
    for (const r of rows) {
      expect(r.attemptsPerArm).toBe(r.attemptsPerCell * 6)
      expect(r.passT).toBe(r.passB)
      expect(r.power.se).toBeGreaterThan(0)
    }
  })
  it('needs no more attempts for a wider margin', () => {
    const [tight, wide] = powerRows(grid, a)
    expect(wide?.attemptsPerCell).toBeLessThanOrEqual((tight?.attemptsPerCell ?? 0) + 2)
  })
  it('expands a deficit grid with a lower treatment pass rate', () => {
    const pts = gridPoints({ ...grid, passTDelta: [0, -0.03] })
    expect(pts.map((p) => p.passT)).toEqual([0.8, 0.8, 0.77, 0.77])
  })
  it('is honest when the cap is too low', () => {
    const [row] = powerRows({ ...grid, margin: [0.05] }, { ...a, maxPerCell: 2 })
    expect(row?.reached).toBe(false)
    expect(formatPowerTable(row === undefined ? [] : [row])).toContain('+')
  })
  it('expands the task counts', () => {
    expect(gridPoints({ ...grid, tasks: [6, 12] }).map((p) => p.tasks)).toEqual([6, 12, 6, 12])
  })
  it('measures the type I error with livo worse by exactly the margin', () => {
    const r = computeTypeI(
      { passB: 0.8, passT: 0, margin: 0.1, costCv: 0.4, trueSaving: 0.3, tasks: 6 },
      15,
      { ...a, confirmSims: 80, confirmBootIters: 60 },
    )
    expect(r.passT).toBeCloseTo(0.7, 9)
    expect(r.falsePassRate).toBeLessThanOrEqual(0.15)
  })
  it('documents its assumptions and prints a table', () => {
    const doc = buildPowerTable([grid], a)
    expect(doc.assumptions).toMatchObject({ targetPower: 0.8, seed: 2, confirmSims: 30 })
    expect(formatPowerTable(doc.rows).split('\n')).toHaveLength(3)
  })
})
