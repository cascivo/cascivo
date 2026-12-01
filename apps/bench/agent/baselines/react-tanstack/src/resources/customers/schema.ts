import { z } from 'zod'

export const customerSummarySchema = z.object({ id: z.string(), name: z.string(), email: z.string() })
export const customerSchema = customerSummarySchema.extend({ notes: z.string() })
export const customerListSchema = z.array(customerSummarySchema)

export type CustomerSummary = z.infer<typeof customerSummarySchema>
export type Customer = z.infer<typeof customerSchema>
