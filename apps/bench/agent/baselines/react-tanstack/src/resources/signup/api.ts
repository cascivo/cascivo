import { z } from 'zod'
import { request } from '@/lib/http'
import type { SignupValues } from './schema'

const created = z.object({ id: z.string() })

export async function postSignup(values: SignupValues): Promise<{ id: string }> {
  const body = {
    name: values.name.trim(),
    email: values.email.trim(),
    workspace: values.workspace.trim(),
    seats: values.seats,
    updates: values.updates,
    acceptedTerms: true,
  }
  const res: unknown = await request('/api/signup', { method: 'POST', body: JSON.stringify(body) })
  return created.parse(res)
}
