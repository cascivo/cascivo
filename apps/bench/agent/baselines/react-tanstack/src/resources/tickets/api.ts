import { z } from 'zod'
import { request } from '@/lib/http'

export const statuses = ['open', 'in-progress', 'done', 'blocked'] as const
export const statusLabels: Record<(typeof statuses)[number], string> = {
  open: 'Open',
  'in-progress': 'In progress',
  done: 'Done',
  blocked: 'Blocked',
}

const ticketSchema = z.object({ id: z.string(), title: z.string(), status: z.string() })
export type Ticket = z.infer<typeof ticketSchema>

export const ticketKeys = { all: ['tickets'] as const }

export async function listTickets(): Promise<Ticket[]> {
  return z.array(ticketSchema).parse(await request<unknown>('/api/tickets'))
}

export async function patchTicket(id: string, status: string): Promise<Ticket> {
  return ticketSchema.parse(
    await request<unknown>(`/api/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  )
}
