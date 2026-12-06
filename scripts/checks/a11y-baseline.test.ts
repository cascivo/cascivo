import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertA11yBaseline,
  diffBaseline,
  loadBaseline,
  violationKeys,
} from './lib/a11y-baseline.ts'

const v = [{ id: 'label', nodes: [{ target: ['#a'] }, { target: ['form', '#b'] }] }]

describe('a11y baseline ratchet', () => {
  it('flattens violations to stable keys', () => {
    assert.deepEqual(violationKeys('s', v), ['s::label::#a', 's::label::form #b'])
  })
  it('fails on a new violation', () => {
    assert.throws(
      () => assertA11yBaseline('s', v, ['s::label::#a']),
      /new a11y violation: s::label::form #b/,
    )
  })
  it('fails when a baselined violation is fixed', () => {
    assert.throws(
      () => assertA11yBaseline('s', [], ['s::label::#a']),
      /remove from a11y-baseline.json/,
    )
  })
  it('passes when found equals baseline, ignoring other suites', () => {
    assert.doesNotThrow(() =>
      assertA11yBaseline('s', v, ['s::label::#a', 's::label::form #b', 'other::x::y']),
    )
    assert.deepEqual(diffBaseline('s', ['other::x::y'], []), { added: [], stale: [] })
  })
  it('checked-in baseline parses', () => {
    assert.ok(Array.isArray(loadBaseline()))
  })
})
