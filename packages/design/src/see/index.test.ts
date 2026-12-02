import { expect, it } from 'vitest'
import { see } from './index.ts'

it('see is a stub', async () => {
  await expect(see('x')).rejects.toThrow(/not implemented/)
})
