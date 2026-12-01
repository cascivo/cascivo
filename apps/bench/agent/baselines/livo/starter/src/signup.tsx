import { Show, Switch, Match, endpoint, mutation, signal } from '@cascivo/livo'
import { form } from '@cascivo/livo/form'
import { Button, Checkbox, Input } from '@cascivo/livo/ui'
import { z } from 'zod'

const Signup = z.object({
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

const signupEndpoint = endpoint<
  {
    name: string
    email: string
    workspace: string
    seats: number
    updates: boolean
    acceptedTerms: true
  },
  { id: string }
>({
  method: 'POST',
  path: '/api/signup',
  output: z.object({ id: z.string() }),
})

const send = mutation(signupEndpoint)
const step = signal(0)
const done = signal<string | null>(null)
const failure = signal<string | null>(null)

const f = form({
  schema: Signup,
  initial: {
    name: '',
    email: '',
    workspace: '',
    seats: Number.NaN,
    updates: false,
    acceptedTerms: false,
  },
  onSubmit: async (v) => {
    failure.value = null
    try {
      await send.run({ ...v, acceptedTerms: true })
      done.value = v.workspace
    } catch {
      failure.value = 'Signup failed. Please try again.'
    }
  },
})

const STEP_FIELDS = [
  ['name', 'email'],
  ['workspace', 'seats'],
  ['updates', 'acceptedTerms'],
] as const

const next = () => {
  const names = STEP_FIELDS[step.value]
  if (names !== undefined && f.validate([...names])) step.value += 1
}
const back = () => {
  if (step.value > 0) step.value -= 1
}

let sending = false
const submit = (e: Event) => {
  e.preventDefault()
  if (sending) return
  sending = true
  void f.submit(e).finally(() => {
    sending = false
  })
}

const seatsText = () => {
  const s = f.field('seats').value
  return Number.isNaN(s) ? '' : String(s)
}

export function SignupWizard() {
  return (
    <main>
      <Show
        when={done.value === null}
        fallback={
          <section>
            <h1>Signup complete</h1>
            <p>Workspace: {done.value}</p>
          </section>
        }
      >
        <form noValidate onSubmit={submit}>
          <Switch>
            <Match when={step.value === 0}>
              <section>
                <h2>Account</h2>
                <Input label="Full name" type="text" required {...f.field('name').input} />
                <Input label="Email" type="text" required {...f.field('email').input} />
                <Button type="button" onClick={next}>
                  Next
                </Button>
              </section>
            </Match>
            <Match when={step.value === 1}>
              <section>
                <h2>Workspace</h2>
                <Input
                  label="Workspace name"
                  type="text"
                  required
                  {...f.field('workspace').input}
                />
                <Input label="Seats" type="number" required {...f.field('seats').input} />
                <Button type="button" variant="secondary" onClick={back}>
                  Back
                </Button>
                <Button type="button" onClick={next}>
                  Next
                </Button>
              </section>
            </Match>
            <Match when={step.value === 2}>
              <section>
                <h2>Preferences</h2>
                <Checkbox label="Send me product updates" {...f.field('updates').input} />
                <Checkbox label="I accept the terms" required {...f.field('acceptedTerms').input} />
                <Button type="button" variant="secondary" onClick={back}>
                  Back
                </Button>
                <Button type="button" onClick={next}>
                  Next
                </Button>
              </section>
            </Match>
            <Match when={step.value === 3}>
              <section>
                <h2>Review</h2>
                <dl>
                  <dt>Full name</dt>
                  <dd>{f.field('name').value}</dd>
                  <dt>Email</dt>
                  <dd>{f.field('email').value}</dd>
                  <dt>Workspace name</dt>
                  <dd>{f.field('workspace').value}</dd>
                  <dt>Seats</dt>
                  <dd>{seatsText()}</dd>
                  <dt>Send me product updates</dt>
                  <dd>{f.field('updates').value ? 'Yes' : 'No'}</dd>
                  <dt>I accept the terms</dt>
                  <dd>{f.field('acceptedTerms').value ? 'Yes' : 'No'}</dd>
                </dl>
                <Show when={failure.value}>
                  <p role="alert">{failure.value}</p>
                </Show>
                <Button type="button" variant="secondary" onClick={back}>
                  Back
                </Button>
                <Button type="submit" disabled={f.submitting}>
                  Submit
                </Button>
              </section>
            </Match>
          </Switch>
        </form>
      </Show>
    </main>
  )
}
