import { route, type Route } from '@cascivo/livo'
import { Tickets } from './tickets'
// livo:imports

export const routes: Route[] = [
  route('/', { component: Tickets }),
  // livo:routes
]
