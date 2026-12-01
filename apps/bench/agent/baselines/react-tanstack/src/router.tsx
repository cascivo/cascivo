import { Outlet, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { resourceRoutes } from '@/resources'

const rootRoute = createRootRoute({
  component: () => (
    <div className="mx-auto max-w-4xl p-6">
      <Outlet />
    </div>
  ),
})

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    ...resourceRoutes.flatMap((make) => make(rootRoute)),
  ]),
})
