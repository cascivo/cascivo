import type { AnyRoute } from '@tanstack/react-router'
import { Link, Outlet, createRoute, useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { HttpError } from '@/lib/http'
import { getCustomer, listCustomers } from './api'

function Layout() {
  const list = useQuery({ queryKey: ['customers'], queryFn: listCustomers })
  return (
    <main className="flex flex-col gap-6 md:flex-row">
      <nav aria-label="Customers" className="md:w-64">
        <h1 className="mb-2 text-2xl font-semibold">Customers</h1>
        {list.isError ? <p role="alert">Could not load customers</p> : null}
        <ul className="flex flex-col gap-1">
          {list.data?.map((c) => (
            <li key={c.id}>
              <Link
                to="/customers/$id"
                params={{ id: c.id }}
                className="underline [&.active]:font-semibold"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section aria-label="Customer detail" className="flex-1">
        <Outlet />
      </section>
    </main>
  )
}

function Empty() {
  return <p>Select a customer</p>
}

function Detail() {
  const { id = '' } = useParams({ strict: false })
  const query = useQuery({ queryKey: ['customers', id], queryFn: () => getCustomer(id), retry: false })
  if (query.error instanceof HttpError && query.error.status === 404) return <p>Customer not found</p>
  if (query.isError) return <p role="alert">Could not load customer</p>
  if (!query.data) return <p>Loading…</p>
  return (
    <article>
      <h2 className="text-xl font-semibold">{query.data.name}</h2>
      <p>{query.data.email}</p>
      <p>{query.data.notes}</p>
    </article>
  )
}

export const customerRoutes = (parent: AnyRoute): AnyRoute[] => {
  const layout = createRoute({ getParentRoute: () => parent, path: '/customers', component: Layout })
  const index = createRoute({ getParentRoute: () => layout, path: '/', component: Empty })
  const detail = createRoute({ getParentRoute: () => layout, path: '$id', component: Detail })
  return [layout.addChildren([index, detail])]
}
