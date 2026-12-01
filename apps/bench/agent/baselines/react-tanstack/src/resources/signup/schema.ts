import { z } from 'zod'

const required = (label: string) => `${label} is required`

export const signupSchema = z.object({
  name: z.string().trim().min(1, required('Full name')),
  email: z
    .string()
    .trim()
    .min(1, required('Email'))
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'),
  workspace: z
    .string()
    .trim()
    .min(1, required('Workspace name'))
    .min(3, 'Workspace name must be at least 3 characters'),
  // valueAsNumber turns an empty input into NaN, which zod reports as a type error.
  seats: z
    .number({ error: required('Seats') })
    .int('Seats must be a whole number')
    .min(1, 'Seats must be at least 1')
    .max(50, 'Seats must be at most 50'),
  updates: z.boolean(),
  acceptedTerms: z.boolean().refine((v) => v, 'You must accept the terms (required)'),
})

export type SignupValues = z.infer<typeof signupSchema>

export const stepFields = [
  ['name', 'email'],
  ['workspace', 'seats'],
  ['updates', 'acceptedTerms'],
] as const satisfies readonly (readonly (keyof SignupValues)[])[]
