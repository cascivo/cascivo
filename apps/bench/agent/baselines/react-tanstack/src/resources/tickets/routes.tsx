import { createRoute, type AnyRoute } from '@tanstack/react-router'
import { STATUSES, STATUS_LABELS, type Status } from './api'
import { useTickets, useUpdateStatus } from './hooks'

function isStatus(value: string): value is Status {
  return STATUSES.some((s) => s === value)
}

function TicketList() {
  const query = useTickets()
  const { mutation } = useUpdateStatus()

  if (query.isPending) return <p>Loading…</p>
  if (query.isError) return <p role="alert">Could not load tickets</p>

  return (
    <main>
      <h1 className="text-2xl font-semibold">Tickets</h1>
      {mutation.isError ? (
        <p role="alert" className="mt-2 text-red-600">
          Could not save
        </p>
      ) : null}
      <ul className="mt-4 divide-y divide-slate-200">
        {query.data.map((ticket) => (
          <li key={ticket.id} className="flex items-center justify-between gap-4 py-3">
            <span>{ticket.title}</span>
            <select
              aria-label={`Status for ${ticket.title}`}
              className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
              value={ticket.status}
              onChange={(e) => {
                const status = e.target.value
                if (isStatus(status)) mutation.mutate({ id: ticket.id, status })
              }}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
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
  createRoute({ getParentRoute: () => parent, path: '/', component: TicketList }),
]
