import { classes } from '@cascivo/css'
import { describe, expect, it } from 'vitest'
import { c } from './classes.ts'

describe('ui/classes.ts', () => {
  it('equals the @cascivo/css class map for every unit the components use', () => {
    for (const [unit, map] of Object.entries(c)) {
      const real = classes[unit as keyof typeof classes] as Record<string, string>
      for (const [local, cls] of Object.entries(map))
        expect(real[local], `${unit}.${local}`).toBe(cls)
    }
  })
})
