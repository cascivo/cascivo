import { Show, endpoint, mutation, signal } from '@cascivo/livo'
import { form } from '@cascivo/livo/form'
import { Button, Checkbox, Input, Stack } from '@cascivo/livo/ui'
import { z } from 'zod'

const Schema = z.object({
  name: z.string().trim().min(1, 'Full name is required'),
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'),
  workspace: z
    .string()
    .trim()
    .min(1, 'Workspace name is required')
    .min(3, 'Workspace name must be at least 3 characters'),
  seats: z
    .number({ error: 'Seats is required' })
    .int('Seats must be a whole number')
    .min(1, 'Seats must be at least 1')
    .max(50, 'Seats must be at most 50'),
  updates: z.boolean(),
  acceptedTerms: z.boolean().refine((v) => v, 'You must accept the terms (required)'),
})

const signup = endpoint<
  { name: string; email: string; workspace: string; seats: number; updates: boolean; acceptedTerms: true },
  { id: string }
>({ method: 'POST', path: '/api/signup', output: z.object({ id: z.string() }) })

const STEPS = [
  ['name', 'email'],
  ['workspace', 'seats'],
  ['updates', 'acceptedTerms'],
] as const

export function SignupWizard() {
  const step = signal(0)
  const done = signal('')
  const save = mutation(signup)
  const f = form({
    schema: Schema,
    initial: { name: '', email: '', workspace: '', seats: 1, updates: false, acceptedTerms: false },
    onSubmit: async (v) => {
      if (save.pending) return
      await save.run({ ...v, acceptedTerms: true })
      done.value = v.workspace
    },
  })
  const next = () => {
    const names = STEPS[step.value]
    if (names && f.validate([...names])) step.value += 1
  }
  const back = () => {
    step.value -= 1
  }
  const yn = (b: boolean) => (b ? 'Yes' : 'No')

  return (
    <main>
      <Show
        when={done.value === ''}
        fallback={
          <section>
            <p>Signup complete: workspace {done.value}</p>
          </section>
        }
      >
        <form noValidate onSubmit={(e: Event) => e.preventDefault()}>
          <Show when={step.value === 0}>
            <Stack>
              <h2>Account</h2>
              <Input label="Full name" type="text" {...f.field('name').input} />
              <Input label="Email" type="text" {...f.field('email').input} />
              <div>
                <Button type="button" onClick={next}>Next</Button>
              </div>
            </Stack>
          </Show>
          <Show when={step.value === 1}>
            <Stack>
              <h2>Workspace</h2>
              <Input label="Workspace name" type="text" {...f.field('workspace').input} />
              <Input label="Seats" type="number" {...f.field('seats').input} />
              <div>
                <Button type="button" onClick={back}>Back</Button>
                <Button type="button" onClick={next}>Next</Button>
              </div>
            </Stack>
          </Show>
          <Show when={step.value === 2}>
            <Stack>
              <h2>Preferences</h2>
              <Checkbox label="Send me product updates" {...f.field('updates').input} />
              <Checkbox label="I accept the terms" {...f.field('acceptedTerms').input} />
              <div>
                <Button type="button" onClick={back}>Back</Button>
                <Button type="button" onClick={next}>Next</Button>
              </div>
            </Stack>
          </Show>
          <Show when={step.value === 3}>
            <Stack>
              <h2>Review</h2>
              <dl>
                <dt>Full name</dt>
                <dd>{f.field('name').value}</dd>
                <dt>Email</dt>
                <dd>{f.field('email').value}</dd>
                <dt>Workspace name</dt>
                <dd>{f.field('workspace').value}</dd>
                <dt>Seats</dt>
                <dd>{String(f.field('seats').value)}</dd>
                <dt>Send me product updates</dt>
                <dd>{yn(f.field('updates').value)}</dd>
                <dt>I accept the terms</dt>
                <dd>{yn(f.field('acceptedTerms').value)}</dd>
              </dl>
              <Show when={save.error}>
                <p role="alert">Could not submit. Please try again.</p>
              </Show>
              <div>
                <Button type="button" onClick={back}>Back</Button>
                <Button type="button" onClick={() => void f.submit().catch(() => undefined)}>
                  Submit
                </Button>
              </div>
            </Stack>
          </Show>
        </form>
      </Show>
    </main>
  )
}
