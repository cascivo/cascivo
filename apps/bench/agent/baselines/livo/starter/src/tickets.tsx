import { For, Show, endpoint, mutation, query } from '@cascivo/livo'
import { Select } from '@cascivo/livo/ui'
import { z } from 'zod'

const Ticket = z.object({ id: z.string(), title: z.string(), status: z.string() })
type T = z.infer<typeof Ticket>

const listTickets = endpoint<void, T[]>({
  method: 'GET',
  path: '/api/tickets',
  output: z.array(Ticket),
})
const patchTicket = endpoint<{ id: string; status: string }, T>({
  method: 'PATCH',
  path: '/api/tickets/:id',
  output: Ticket,
})

const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'blocked', label: 'Blocked' },
]

export function Tickets() {
  const tickets = query(listTickets)
  const save = mutation(patchTicket, {
    optimistic: (cache, v) =>
      cache.update(listTickets, undefined, (rows) =>
        rows.map((t) => (t.id === v.id ? { ...t, status: v.status } : t)),
      ),
  })
  return (
    <main>
      <h1>Tickets</h1>
      <Show when={save.error}>
        <p role="alert">Could not save</p>
      </Show>
      <ul>
        <For each={tickets.data}>
          {(t) => (
            <li>
              <span>{t.title}</span>
              <Select
                label={`Status for ${t.title}`}
                value={t.status}
                options={STATUSES}
                onValueChange={(status) =>
                  void save.run({ id: t.id, status }).catch(() => undefined)
                }
              />
            </li>
          )}
        </For>
      </ul>
    </main>
  )
}
