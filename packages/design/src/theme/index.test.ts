import { expect, it } from 'vitest'
import { theme } from './index.ts'

it('theme is a stub', () => {
  expect(() => theme('x')).toThrow(/not implemented/)
})
