import { request } from '@/lib/http'
import { customerSchema, customerSummarySchema } from './schema'

export async function listCustomers() {
  return customerSummarySchema.array().parse(await request<unknown>('/api/customers'))
}

export async function getCustomer(id: string) {
  return customerSchema.parse(await request<unknown>(`/api/customers/${encodeURIComponent(id)}`))
}
