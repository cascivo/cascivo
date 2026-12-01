import { z } from 'zod'
import { request } from '@/lib/http'
import { customerSchema, customerSummarySchema } from './schema'

export async function listCustomers() {
  return z.array(customerSummarySchema).parse(await request<unknown>('/api/customers'))
}

export async function getCustomer(id: string) {
  return customerSchema.parse(await request<unknown>(`/api/customers/${encodeURIComponent(id)}`))
}
