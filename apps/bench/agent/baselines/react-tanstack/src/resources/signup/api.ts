import { request } from '@/lib/http'
import { signupResponseSchema, type SignupValues } from './schema'

export async function postSignup(values: SignupValues) {
  const body = {
    name: values.name.trim(),
    email: values.email.trim(),
    workspace: values.workspace.trim(),
    seats: Number(values.seats),
    updates: values.updates,
    acceptedTerms: true,
  }
  const res = await request<unknown>('/api/signup', { method: 'POST', body: JSON.stringify(body) })
  return signupResponseSchema.parse(res)
}
