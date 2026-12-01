import { z } from 'zod'

// Seats is held as the raw input string so an empty field reads as "required" rather than NaN.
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
    .string()
    .trim()
    .min(1, 'Seats is required')
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 50, {
      message: 'Seats must be a whole number from 1 to 50',
    }),
  updates: z.boolean(),
  acceptedTerms: z.boolean().refine((v) => v, { message: 'You must accept the terms (required)' }),
})

export type SignupValues = z.infer<typeof signupSchema>

export const signupResponseSchema = z.object({ id: z.string() })

export const stepFields = [
  ['name', 'email'],
  ['workspace', 'seats'],
  ['updates', 'acceptedTerms'],
] as const satisfies readonly (readonly (keyof SignupValues)[])[]
