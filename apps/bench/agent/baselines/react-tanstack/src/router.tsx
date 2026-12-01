import { Link, Outlet, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { resourceRoutes } from '@/resources'

const rootRoute = createRootRoute({
  component: () => (
    <div className="mx-auto max-w-4xl p-6">
      <Outlet />
    </div>
  ),
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => (
    <main>
      <h1 className="text-2xl font-semibold">Home</h1>
      <Link to="/">Home</Link> <Link to="/customers">Customers</Link>
    </main>
  ),
})

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    ...resourceRoutes.flatMap((make) => make(rootRoute)),
  ]),
})
