import { Show, endpoint, mutation, signal } from '@cascivo/livo'
import { form } from '@cascivo/livo/form'
import { Button, Checkbox, Input } from '@cascivo/livo/ui'
import { z } from 'zod'

const Signup = z.object({
  name: z.string().min(1, { error: 'Full name is required', abort: true }),
  email: z
    .string()
    .min(1, { error: 'Email is required', abort: true })
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'),
  workspace: z
    .string()
    .min(1, { error: 'Workspace name is required', abort: true })
    .min(3, 'Workspace name must be at least 3 characters'),
  seats: z
    .number({ error: 'Seats is required' })
    .int('Seats must be a whole number')
    .min(1, 'Seats must be at least 1')
    .max(50, 'Seats must be at most 50'),
  updates: z.boolean(),
  acceptedTerms: z.boolean().refine((v) => v, 'You must accept the terms'),
})

const postSignup = endpoint<
  { name: string; email: string; workspace: string; seats: number; updates: boolean; acceptedTerms: true },
  { id: string }
>({
  method: 'POST',
  path: '/api/signup',
  output: z.object({ id: z.string() }),
})

const STEPS = [
  ['name', 'email'],
  ['workspace', 'seats'],
  ['updates', 'acceptedTerms'],
] as const

const save = mutation(postSignup)

const step = signal(0)
const done = signal<string | undefined>(undefined)
const failure = signal<string | undefined>(undefined)

const f = form({
  schema: Signup,
  initial: { name: '', email: '', workspace: '', seats: Number.NaN, updates: false, acceptedTerms: false },
  onSubmit: async (v) => {
    failure.value = undefined
    try {
      await save.run({ ...v, acceptedTerms: true })
      done.value = v.workspace
    } catch {
      failure.value = 'Could not complete signup. Please try again.'
    }
  },
})

const next = () => {
  const names = STEPS[step.value]
  if (names !== undefined && f.validate([...names])) step.value += 1
}
const back = () => {
  if (step.value > 0) step.value -= 1
}

export function SignupWizard() {
  return (
    <main>
      <Show
        when={done.value === undefined}
        fallback={
          <section>
            <h1>Signup complete</h1>
            <p>Signup complete: {done.value}</p>
          </section>
        }
      >
        <form noValidate onSubmit={(e) => void f.submit(e)}>
          <Show when={step.value === 0}>
            <h2>Account</h2>
            <Input label="Full name" type="text" {...f.field('name').input} />
            <Input label="Email" type="text" {...f.field('email').input} />
            <Button type="button" onClick={next}>
              Next
            </Button>
          </Show>
          <Show when={step.value === 1}>
            <h2>Workspace</h2>
            <Input label="Workspace name" type="text" {...f.field('workspace').input} />
            <Input label="Seats" type="number" {...f.field('seats').input} />
            <Button type="button" onClick={back}>
              Back
            </Button>
            <Button type="button" onClick={next}>
              Next
            </Button>
          </Show>
          <Show when={step.value === 2}>
            <h2>Preferences</h2>
            <Checkbox label="Send me product updates" {...f.field('updates').input} />
            <Checkbox label="I accept the terms" {...f.field('acceptedTerms').input} />
            <Button type="button" onClick={back}>
              Back
            </Button>
            <Button type="button" onClick={next}>
              Next
            </Button>
          </Show>
          <Show when={step.value === 3}>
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
              <dt>Product updates</dt>
              <dd>{f.field('updates').value ? 'Yes' : 'No'}</dd>
              <dt>Terms accepted</dt>
              <dd>{f.field('acceptedTerms').value ? 'Yes' : 'No'}</dd>
            </dl>
            <Show when={failure.value}>
              <p role="alert">{failure.value}</p>
            </Show>
            <Button type="button" onClick={back}>
              Back
            </Button>
            <Button type="submit" disabled={f.submitting}>
              Submit
            </Button>
          </Show>
        </form>
      </Show>
    </main>
  )
}
