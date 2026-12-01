import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { listTickets, patchTicket } from './api'
import type { Ticket } from './schema'

export const ticketKeys = { all: ['tickets'] as const }

export function useTickets() {
  return useQuery({ queryKey: ticketKeys.all, queryFn: listTickets })
}

export function useUpdateStatus() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; status: string }) => patchTicket(v.id, v.status),
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: ticketKeys.all })
      const previous = client.getQueryData<Ticket[]>(ticketKeys.all)
      client.setQueryData<Ticket[]>(ticketKeys.all, (rows = []) =>
        rows.map((t) => (t.id === v.id ? { ...t, status: v.status } : t)),
      )
      return { previous }
    },
    onError: (_error, v, context) => {
      // Restore only this ticket so a concurrent edit on another one survives.
      const before = context?.previous?.find((t) => t.id === v.id)
      if (before === undefined) return
      client.setQueryData<Ticket[]>(ticketKeys.all, (rows = []) =>
        rows.map((t) => (t.id === v.id ? before : t)),
      )
    },
    onSettled: () => client.invalidateQueries({ queryKey: ticketKeys.all }),
  })
}
