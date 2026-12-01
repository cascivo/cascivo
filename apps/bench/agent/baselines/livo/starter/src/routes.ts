import { route, type Route } from '@cascivo/livo'
import { SignupWizard } from './signup'
// livo:imports

export const routes: Route[] = [
  route('/', { component: SignupWizard }),
  // livo:routes
]
