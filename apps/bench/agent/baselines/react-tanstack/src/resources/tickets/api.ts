import { request } from '@/lib/http'
import { ticketSchema, type Ticket } from './schema'

export async function listTickets(): Promise<Ticket[]> {
  const body: unknown = await request<unknown>('/api/tickets')
  return ticketSchema.array().parse(body)
}

export async function patchTicket(id: string, status: string): Promise<Ticket> {
  const body: unknown = await request<unknown>(`/api/tickets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
  return ticketSchema.parse(body)
}
