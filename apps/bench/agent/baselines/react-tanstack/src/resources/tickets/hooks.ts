import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { listTickets, patchTicket, ticketKeys, type Status, type Ticket } from './api'

export function useTickets() {
  return useQuery({ queryKey: ticketKeys.all, queryFn: listTickets })
}

const MUTATION_KEY = ['tickets', 'status'] as const

export function useUpdateStatus() {
  const client = useQueryClient()
  const inFlight = useIsMutating({ mutationKey: MUTATION_KEY })
  const mutation = useMutation({
    mutationKey: MUTATION_KEY,
    mutationFn: (v: { id: string; status: Status }) => patchTicket(v.id, v.status),
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: ticketKeys.all })
      const previous = client
        .getQueryData<Ticket[]>(ticketKeys.all)
        ?.find((t) => t.id === v.id)?.status
      client.setQueryData<Ticket[]>(ticketKeys.all, (rows = []) =>
        rows.map((t) => (t.id === v.id ? { ...t, status: v.status } : t)),
      )
      return { previous }
    },
    // Restore only this ticket so other in-flight edits are untouched.
    onError: (_error, v, context) => {
      const previous = context?.previous
      if (previous === undefined) return
      client.setQueryData<Ticket[]>(ticketKeys.all, (rows = []) =>
        rows.map((t) => (t.id === v.id ? { ...t, status: previous } : t)),
      )
    },
    // Refetching while another edit is pending would overwrite its optimistic value.
    onSettled: () => {
      if (client.isMutating({ mutationKey: MUTATION_KEY }) <= 1) {
        return client.invalidateQueries({ queryKey: ticketKeys.all })
      }
      return undefined
    },
  })
  return { mutation, inFlight }
}
