import { request } from '@/lib/http'
import type { SignupValues } from './schema'

export function postSignup(values: SignupValues) {
  return request<{ id: string }>('/api/signup', {
    method: 'POST',
    body: JSON.stringify({
      name: values.name.trim(),
      email: values.email.trim(),
      workspace: values.workspace.trim(),
      seats: values.seats,
      updates: values.updates,
      acceptedTerms: true,
    }),
  })
}
