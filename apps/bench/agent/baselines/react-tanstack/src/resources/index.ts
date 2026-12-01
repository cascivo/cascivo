import type { AnyRoute } from '@tanstack/react-router'
import { ticketRoutes } from './tickets/routes'
// scaffold:imports (kept by scripts/scaffold-crud.mjs: it adds a line before this marker and the next)
export const resourceRoutes: ((parent: AnyRoute) => AnyRoute[])[] = [
  ticketRoutes,
  // scaffold:routes
]
