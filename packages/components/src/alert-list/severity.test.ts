import { describe, expect, it } from 'vitest'
import {
  countAlerts,
  filterUnacked,
  flashFor,
  isUnacked,
  liveFor,
  needsAck,
  sortAlerts,
  topSeverity,
  type AlertRecord,
} from './severity'

const a = (
  id: string,
  severity: AlertRecord['severity'],
  raisedAt: number,
  acknowledged?: boolean,
): AlertRecord =>
  acknowledged === undefined ? { id, severity, raisedAt } : { id, severity, raisedAt, acknowledged }

describe('severity model', () => {
  it('needs ack only for critical and high', () => {
    expect(
      ['critical', 'high', 'medium', 'low', 'diagnostic'].map((s) => needsAck(s as never)),
    ).toEqual([true, true, false, false, false])
  })

  it('sorts by severity, unacked first, then newest, then id', () => {
    const sorted = sortAlerts([
      a('low', 'low', 5),
      a('c-acked', 'critical', 9, true),
      a('c-old', 'critical', 1),
      a('c-new', 'critical', 2),
      a('b', 'medium', 3),
      a('a', 'medium', 3),
    ])
    expect(sorted.map((x) => x.id)).toEqual(['c-new', 'c-old', 'c-acked', 'a', 'b', 'low'])
  })

  it('does not mutate its input', () => {
    const input = [a('x', 'low', 1), a('y', 'critical', 1)]
    sortAlerts(input)
    expect(input.map((x) => x.id)).toEqual(['x', 'y'])
  })

  it('filters unacknowledged', () => {
    const list = [a('1', 'critical', 1), a('2', 'critical', 1, true), a('3', 'low', 1)]
    expect(filterUnacked(list).map((x) => x.id)).toEqual(['1'])
    expect(isUnacked(a('3', 'low', 1))).toBe(false)
  })

  it('counts', () => {
    const c = countAlerts([a('1', 'critical', 1), a('2', 'high', 1, true), a('3', 'low', 1)])
    expect(c.total).toBe(3)
    expect(c.unacked).toBe(1)
    expect(c.bySeverity.critical).toBe(1)
    expect(c.unackedBySeverity.high).toBe(0)
  })

  it('finds the top severity', () => {
    expect(topSeverity([])).toBeUndefined()
    expect(topSeverity([a('1', 'low', 1), a('2', 'high', 1)])).toBe('high')
  })

  it('maps live politeness and flash tier', () => {
    expect(liveFor(a('1', 'critical', 1))).toBe('assertive')
    expect(liveFor(a('1', 'critical', 1, true))).toBe('polite')
    expect(liveFor(a('1', 'high', 1))).toBe('polite')
    expect(flashFor(a('1', 'critical', 1))).toBe('fast')
    expect(flashFor(a('1', 'high', 1))).toBe('slow')
    expect(flashFor(a('1', 'high', 1, true))).toBeUndefined()
    expect(flashFor(a('1', 'medium', 1))).toBeUndefined()
  })
})
