import { expect, it } from 'vitest'
import { catalogue } from './index.ts'

it('catalogue is a stub', () => {
  expect(() => catalogue()).toThrow(/not implemented/)
})
