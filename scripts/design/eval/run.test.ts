import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MAX_ROUNDS, fill, markdown, parseBriefs, roundsToClean } from './run.ts'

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

  it('markdown prints one row per brief with both arms, and marks a missed cap', () => {
    const row = (arm: 'a' | 'b', errors: number[]) => ({
      arm,
      id: 'landing',
      rounds: errors.map((e) => ({ errors: e, warnings: 0, score: 100 - e })),
      roundsToClean: roundsToClean(errors),
      finalScore: 90,
      finalErrors: errors.at(-1) ?? 0,
      pageBytes: 2048,
      tokens: arm === 'b' ? 41_500 : null,
    })
    const lines = markdown([row('a', [2, 1, 1, 1]), row('b', [1, 0])]).split('\n')
    assert.equal(lines.length, 3)
    assert.equal(
      lines[2],
      `| landing | 98 (2e) | >${MAX_ROUNDS} | 90 (1e) | - | 2.0 | 99 (1e) | 1 | 90 (0e) | 42k | 2.0 |`,
    )
  })
})
