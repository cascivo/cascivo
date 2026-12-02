import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  MAX_ROUNDS,
  fill,
  looksMarkdown,
  markdown,
  parseBriefs,
  parseCell,
  parseVerdicts,
  roundsToClean,
  sideOfA,
  stats,
  tally,
} from './run.ts'

describe('design eval harness', () => {
  it('parseBriefs rejects anything but slug ids with a brief', () => {
    assert.deepEqual(parseBriefs([{ id: 'a-1', brief: 'x', extra: 1 }]), [
      { id: 'a-1', brief: 'x' },
    ])
    assert.throws(() => parseBriefs({}), /array/)
    assert.throws(() => parseBriefs([{ id: '../x', brief: 'x' }]), /slug/)
    assert.throws(() => parseBriefs([{ id: 'a' }]), /string brief/)
  })

  it('fill replaces known placeholders and keeps unknown ones visible', () => {
    assert.equal(fill('{{DIR}}/x {{NOPE}}', { DIR: '/d' }), '/d/x {{NOPE}}')
  })

  it('roundsToClean is the first round without errors, null when never', () => {
    assert.equal(roundsToClean([0]), 0)
    assert.equal(roundsToClean([3, 1, 0, 0]), 2)
    assert.equal(roundsToClean([2, 1]), null)
    assert.equal(roundsToClean([]), null)
  })

  it('parseCell splits brief and run, and rejects anything else', () => {
    assert.deepEqual(parseCell('list-detail-3'), { id: 'list-detail', run: 3 })
    assert.throws(() => parseCell('pricing'), /<brief>-<run>/)
    assert.throws(() => parseCell('../x-1'), /<brief>-<run>/)
  })

  it('stats gives mean, sample sd and range; one value has no spread', () => {
    assert.deepEqual(stats([90, 100, 95]), { n: 3, mean: 95, sd: 5, min: 90, max: 100 })
    assert.deepEqual(stats([7]), { n: 1, mean: 7, sd: 0, min: 7, max: 7 })
    assert.equal(stats([]).n, 0)
  })

  const row = (arm: 'a' | 'b', run: number, errors: number[], finalScore: number) => ({
    arm,
    id: 'landing',
    run,
    rounds: errors.map((e) => ({ errors: e, warnings: 0, score: 100 - e })),
    roundsToClean: roundsToClean(errors),
    finalScore,
    finalErrors: errors.at(-1) ?? 0,
    pageBytes: 2048,
    tokens: arm === 'b' ? 41_500 : null,
  })

  it('markdown pools the runs of a brief per arm, marks a missed cap, and adds a total', () => {
    const lines = markdown([
      row('a', 1, [2, 1, 1, 1], 80),
      row('a', 2, [0], 90),
      row('b', 1, [1, 0], 100),
      row('b', 2, [0], 98),
    ]).split('\n')
    assert.equal(lines.length, 4)
    assert.equal(
      lines[2],
      `| landing | 2+2 | 99.0 ± 1.4 (98-100) | 85.0 ± 7.1 (80-90) | 2.00 (1 >${MAX_ROUNDS}) | - | 2.0 | 99.5 ± 0.7 (99-100) | 99.0 ± 1.4 (98-100) | 0.50 | 42k | 2.0 |`,
    )
    assert.ok(lines[3]!.startsWith('| **all** | 2+2 |'))
  })

  it('sideOfA is stable per cell and uses both sides', () => {
    assert.equal(sideOfA('landing-1'), sideOfA('landing-1'))
    const sides = new Set(
      ['landing', 'pricing', 'dashboard', 'settings'].flatMap((id) =>
        [1, 2, 3].map((run) => sideOfA(`${id}-${run}`)),
      ),
    )
    assert.deepEqual([...sides].sort(), ['L', 'R'])
  })

  it('parseVerdicts keeps well-formed entries only; tally un-blinds them', () => {
    const verdicts = parseVerdicts([
      { run: 1, winner: 'L', reason: 'serif display' },
      { run: 2, winner: 'tie' },
      { run: 3, winner: 'left' },
      { run: 'x', winner: 'R' },
      'nope',
    ])
    assert.deepEqual(verdicts, [
      { run: 1, winner: 'L', reason: 'serif display' },
      { run: 2, winner: 'tie', reason: '' },
    ])
    assert.throws(() => parseVerdicts({}), /array/)
    const aLeft = sideOfA('landing-1') === 'L'
    assert.deepEqual(tally('landing', verdicts), {
      id: 'landing',
      a: aLeft ? 1 : 0,
      b: aLeft ? 0 : 1,
      tie: 1,
    })
    assert.equal(
      looksMarkdown([{ id: 'landing', a: 1, b: 2, tie: 0 }])
        .split('\n')
        .at(-1),
      '| **all** | 1 | 2 | 0 |',
    )
  })
})
