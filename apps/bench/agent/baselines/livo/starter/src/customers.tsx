import { For, HttpError, Link, Show, endpoint, query } from '@cascivo/livo'
import { z } from 'zod'

const Summary = z.object({ id: z.string(), name: z.string(), email: z.string() })
const Full = Summary.extend({ notes: z.string() })

const listCustomers = endpoint<void, z.infer<typeof Summary>[]>({
  method: 'GET',
  path: '/api/customers',
  output: z.array(Summary),
})
const getCustomer = endpoint<{ id: string }, z.infer<typeof Full>>({
  method: 'GET',
  path: '/api/customers/:id',
  output: Full,
})

function Detail(props: { id: string }) {
  const c = query(getCustomer, () => ({ id: props.id }))
  return (
    <section aria-label="Customer detail">
      <Show when={c.error instanceof HttpError && c.error.status === 404}>
        <p>Customer not found</p>
      </Show>
      <Show when={c.data}>
        {(row) => (
          <article>
            <h2>{row().name}</h2>
            <p>{row().email}</p>
            <p>{row().notes}</p>
          </article>
        )}
      </Show>
    </section>
  )
}

export function Customers(props: { id: string | undefined }) {
  const customers = query(listCustomers)
  return (
    <main>
      <h1>Customers</h1>
      <div style="display:flex;gap:2rem;align-items:flex-start">
        <nav aria-label="Customers">
          <ul>
            <For each={customers.data}>
              {(row) => (
                <li>
                  <Link to={`/customers/${row.id}`}>{row.name}</Link>
                </li>
              )}
            </For>
          </ul>
        </nav>
        <Show when={props.id}>{(id) => <Detail id={id()} />}</Show>
      </div>
    </main>
  )
}
