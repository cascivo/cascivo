import { z } from 'zod'
import { request } from '@/lib/http'

export const STATUSES = ['open', 'in-progress', 'done', 'blocked'] as const
export type Status = (typeof STATUSES)[number]

export const STATUS_LABELS: Record<Status, string> = {
  open: 'Open',
  'in-progress': 'In progress',
  done: 'Done',
  blocked: 'Blocked',
}

const ticketSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(STATUSES),
})
export type Ticket = z.infer<typeof ticketSchema>

export const ticketKeys = { all: ['tickets'] as const }

export async function listTickets(): Promise<Ticket[]> {
  return z.array(ticketSchema).parse(await request<unknown>('/api/tickets'))
}

export async function patchTicket(id: string, status: Status): Promise<Ticket> {
  return ticketSchema.parse(
    await request<unknown>(`/api/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  )
}
