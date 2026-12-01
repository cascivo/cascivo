import { z } from 'zod'

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Full name is required'),
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'),
  workspace: z
    .string()
    .trim()
    .min(1, 'Workspace name is required')
    .min(3, 'Workspace name must be at least 3 characters'),
  seats: z
    .number({ error: 'Seats is required' })
    .int('Seats must be a whole number')
    .min(1, 'Seats must be at least 1')
    .max(50, 'Seats must be at most 50'),
  updates: z.boolean(),
  acceptedTerms: z.boolean().refine((v) => v, 'You must accept the terms'),
})

export type SignupValues = z.infer<typeof signupSchema>

export const stepFields = [
  ['name', 'email'],
  ['workspace', 'seats'],
  ['updates', 'acceptedTerms'],
] as const satisfies readonly (readonly (keyof SignupValues)[])[]
