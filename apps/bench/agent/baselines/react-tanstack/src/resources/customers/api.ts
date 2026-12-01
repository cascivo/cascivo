import { request } from '@/lib/http'
import { customerListSchema, customerSchema } from './schema'

export async function listCustomers() {
  return customerListSchema.parse(await request<unknown>('/api/customers'))
}

export async function getCustomer(id: string) {
  return customerSchema.parse(await request<unknown>(`/api/customers/${encodeURIComponent(id)}`))
}
