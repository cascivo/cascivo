import { Link, Outlet, createRoute, useParams } from '@tanstack/react-router'
import type { AnyRoute } from '@tanstack/react-router'
import { HttpError } from '@/lib/http'
import { useCustomer, useCustomers } from './hooks'

function CustomersLayout() {
  const customers = useCustomers()
  return (
    <main className="flex flex-col gap-6 md:flex-row">
      <nav aria-label="Customers" className="md:w-64">
        <h1 className="mb-2 text-2xl font-semibold">Customers</h1>
        {customers.isPending ? <p>Loading…</p> : null}
        {customers.isError ? <p role="alert">Could not load customers</p> : null}
        <ul className="flex flex-col gap-1">
          {customers.data?.map((c) => (
            <li key={c.id}>
              <Link
                to="/customers/$id"
                params={{ id: c.id }}
                className="underline-offset-2 hover:underline data-[status=active]:font-semibold"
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

function CustomerDetail() {
  const { id = '' } = useParams({ strict: false })
  const query = useCustomer(id)
  if (query.error instanceof HttpError && query.error.status === 404)
    return <p>Customer not found</p>
  if (query.isError) return <p role="alert">Could not load customer</p>
  if (!query.data) return <p>Loading…</p>
  return (
    <article>
      <h2 className="text-xl font-semibold">{query.data.name}</h2>
      <p>{query.data.email}</p>
      <p className="mt-2 whitespace-pre-wrap">{query.data.notes}</p>
    </article>
  )
}

export function customerRoutes(parent: AnyRoute): AnyRoute[] {
  const layout = createRoute({
    getParentRoute: () => parent,
    path: '/customers',
    component: CustomersLayout,
  })
  const detail = createRoute({
    getParentRoute: () => layout,
    path: '$id',
    component: CustomerDetail,
  })
  return [layout.addChildren([detail])]
}
