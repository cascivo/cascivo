import { route, type Route } from '@cascivo/livo'
import { Customers } from './customers'
// livo:imports

export const routes: Route[] = [
  route('/', { component: () => Customers({ id: () => undefined }) }),
  route('/customers', { component: () => Customers({ id: () => undefined }) }),
  route('/customers/:id', { component: (props) => Customers({ id: () => props.params.id }) }),
  // livo:routes
]
