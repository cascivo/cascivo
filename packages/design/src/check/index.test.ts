import { expect, it } from 'vitest'
import { check } from './index.ts'

it('check is a stub', async () => {
  await expect(check('x')).rejects.toThrow(/not implemented/)
})
