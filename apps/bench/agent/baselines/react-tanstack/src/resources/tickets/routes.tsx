import { createRoute, type AnyRoute } from '@tanstack/react-router'
import { TicketList } from './list'

export const ticketRoutes = (parent: AnyRoute): AnyRoute[] => [
  createRoute({ getParentRoute: () => parent, path: '/tickets', component: TicketList }),
]
