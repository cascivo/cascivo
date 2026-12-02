import { expect, it } from 'vitest'
import { init } from './index.ts'

it('init is a stub', async () => {
  await expect(init()).rejects.toThrow(/not implemented/)
})
