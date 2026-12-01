import { Outlet, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { resourceRoutes } from '@/resources'
import { TicketList } from '@/resources/tickets/routes'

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
  component: TicketList,
})

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    ...resourceRoutes.flatMap((make) => make(rootRoute)),
  ]),
})
