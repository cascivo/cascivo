import { expect, it } from 'vitest'
import { plan } from './index.ts'

it('plan is a stub', () => {
  expect(() => plan('x')).toThrow(/not implemented/)
})
