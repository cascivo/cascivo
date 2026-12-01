import { route, type Route } from '@cascivo/livo'
import { Home } from './home'
// livo:imports

export const routes: Route[] = [
  route('/', { component: Home }),
  // livo:routes
]
