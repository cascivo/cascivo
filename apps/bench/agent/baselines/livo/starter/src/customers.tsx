import { For, HttpError, Link, Show, endpoint, query } from '@cascivo/livo'
import { z } from 'zod'

const Summary = z.object({ id: z.string(), name: z.string(), email: z.string() })
const Customer = Summary.extend({ notes: z.string() })

const listCustomers = endpoint<void, z.infer<typeof Summary>[]>({
  method: 'GET',
  path: '/api/customers',
  output: z.array(Summary),
})
const getCustomer = endpoint<{ id: string }, z.infer<typeof Customer>>({
  method: 'GET',
  path: '/api/customers/:id',
  output: Customer,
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
          <>
            <h2>{row().name}</h2>
            <p>{row().email}</p>
            <p>{row().notes}</p>
          </>
        )}
      </Show>
    </section>
  )
}

export function Customers(props: { id: string | undefined }) {
  const customers = query(listCustomers)
  return (
    <main style="display:flex;gap:2rem">
      <nav aria-label="Customers">
        <h1>Customers</h1>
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
    </main>
  )
}
