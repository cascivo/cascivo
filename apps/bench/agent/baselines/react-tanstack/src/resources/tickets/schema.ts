import { z } from 'zod'

export const statuses = ['open', 'in-progress', 'done', 'blocked'] as const
export const statusLabels: Record<(typeof statuses)[number], string> = {
  open: 'Open',
  'in-progress': 'In progress',
  done: 'Done',
  blocked: 'Blocked',
}

export const ticketSchema = z.object({ id: z.string(), title: z.string(), status: z.string() })
export type Ticket = z.infer<typeof ticketSchema>
