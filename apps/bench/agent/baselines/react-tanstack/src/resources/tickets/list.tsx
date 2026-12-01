import { useTickets, useUpdateStatus } from './hooks'
import { statusLabels, statuses } from './schema'

export function TicketList() {
  const query = useTickets()
  const update = useUpdateStatus()

  if (query.isPending) return <p>Loading…</p>
  if (query.isError) return <p role="alert">Could not load tickets</p>

  return (
    <main>
      <h1 className="text-2xl font-semibold">Tickets</h1>
      {update.isError && <p role="alert">Could not save</p>}
      <ul className="mt-4 space-y-2">
        {query.data.map((ticket) => (
          <li key={ticket.id} className="flex items-center justify-between gap-4 border-b py-2">
            <span>{ticket.title}</span>
            <select
              aria-label={`Status for ${ticket.title}`}
              className="rounded border px-2 py-1"
              value={ticket.status}
              onChange={(e) => update.mutate({ id: ticket.id, status: e.target.value })}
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
