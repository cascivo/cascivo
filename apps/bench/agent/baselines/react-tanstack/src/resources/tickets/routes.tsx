import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createRoute, type AnyRoute } from '@tanstack/react-router'
import {
  listTickets,
  patchTicket,
  statusLabels,
  statuses,
  ticketKeys,
  type Ticket,
} from './api'

function TicketList() {
  const client = useQueryClient()
  const query = useQuery({ queryKey: ticketKeys.all, queryFn: listTickets })

  const mutation = useMutation({
    mutationFn: (v: { id: string; status: string }) => patchTicket(v.id, v.status),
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
    onError: (_error, v, context) => {
      // Restore only this ticket so a concurrent edit on another ticket is kept.
      const previous = context?.previous
      if (previous === undefined) return
      client.setQueryData<Ticket[]>(ticketKeys.all, (rows = []) =>
        rows.map((t) => (t.id === v.id ? { ...t, status: previous } : t)),
      )
    },
    onSuccess: (saved) =>
      client.setQueryData<Ticket[]>(ticketKeys.all, (rows = []) =>
        rows.map((t) => (t.id === saved.id ? saved : t)),
      ),
  })

  if (query.isPending) return <p>Loading…</p>
  if (query.isError) return <p role="alert">Could not load tickets</p>

  return (
    <main>
      <h1 className="text-2xl font-semibold">Tickets</h1>
      {mutation.isError ? (
        <p role="alert" className="my-2 text-red-600">
          Could not save
        </p>
      ) : null}
      <ul className="mt-4 divide-y">
        {query.data.map((ticket) => (
          <li key={ticket.id} className="flex items-center justify-between gap-4 py-3">
            <span>{ticket.title}</span>
            <select
              aria-label={`Status for ${ticket.title}`}
              className="rounded-md border px-2 py-1"
              value={ticket.status}
              onChange={(e) => mutation.mutate({ id: ticket.id, status: e.target.value })}
            >
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {statusLabels[s]}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </main>
  )
}

export const ticketRoutes = (parent: AnyRoute): AnyRoute[] => [
  createRoute({ getParentRoute: () => parent, path: '/tickets', component: TicketList }),
]
export { TicketList }
