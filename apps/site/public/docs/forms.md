<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/forms.md
  registry v1.14.0 · generated 2026-12-09
-->

# Forms

cascivo's form layer is a signal-backed store (`createForm` / `useForm`), a `<Form>` element that
submits it, and `<Field>` to wire the label, hint and error of one control. Values, errors, touched
flags and the submitting flag are all signals, so typing in a field updates only what reads it: the
form does not re-render on every keystroke.

All of it is exported from `@cascivo/react`.

## A first form

`useForm` creates the store once per mount; the config is read on the first render only. `field(name)`
returns `{ value, onChange, onBlur, error }` for one field.

```tsx
import { Button, Field, Form, Input, useForm } from '@cascivo/react'
import { useSignals } from '@cascivo/core'

export function InviteForm({ onInvite }: { onInvite: (email: string) => Promise<void> }) {
  useSignals() // this component reads signals in render
  const form = useForm({
    initialValues: { email: '' },
    validate: (v) => (v.email.includes('@') ? {} : { email: 'Enter an email address' }),
  })
  const email = form.field('email')

  return (
    <Form form={form} onValid={(v) => onInvite(v.email)}>
      <Field label="Email" error={email.error}>
        <Input
          type="email"
          value={email.value}
          onChange={(e) => email.onChange(e.target.value)}
          onBlur={email.onBlur}
        />
      </Field>
      <Button type="submit" loading={form.submitting.value}>
        Send invite
      </Button>
    </Form>
  )
}
```

`<Form>` renders a `<form noValidate>`, prevents the default submit and calls `form.submit(onValid)`.
It never trusts the browser's validation bubbles; your `validate` or `schema` is the source of truth.
`onValid` runs only when validation returns no errors, and may be async: `form.submitting` is `true`
until it settles.

## Validation

There are two hooks, and they combine. On every submit the store runs `schema` first; if that finds
no errors it runs `validate`. The first error per field wins.

- `validate(values)` returns a map of field name to message. An empty map is valid. It may return a
  promise, which is how you ask the server whether a name is taken.
- `schema` is any [Standard Schema](https://standardschema.dev) V1 object: zod, valibot, arktype or
  your own. cascivo does not depend on any of them.

```tsx
import { createForm } from '@cascivo/react'
import type { StandardSchemaV1 } from '@cascivo/react'

// Any library's schema works; this one is hand-written to show the shape.
const signupSchema: StandardSchemaV1<{ name: string; age: number }> = {
  '~standard': {
    version: 1,
    vendor: 'example',
    validate(input) {
      const v = input as { name?: unknown; age?: unknown }
      const issues: { message: string; path: string[] }[] = []
      if (typeof v.name !== 'string' || v.name.trim() === '') {
        issues.push({ message: 'Name is required', path: ['name'] })
      }
      if (typeof v.age !== 'number' || v.age < 18) {
        issues.push({ message: 'Must be 18 or older', path: ['age'] })
      }
      return issues.length > 0
        ? { issues }
        : { value: { name: String(v.name), age: Number(v.age) } }
    },
  },
}

export const signup = createForm({
  initialValues: { name: '', age: 0 },
  schema: signupSchema,
  validateOnChange: true,
})
```

An issue is attached to the field named by the first segment of its `path`. An issue with no path is
dropped, so put form-level messages in `validate` or show them yourself (below).

By default nothing is validated until submit. `validateOnChange: true` revalidates on every
`setValue` / `field().onChange` and updates only the changed field's error, which leaves the other
fields' errors alone until submit. Out-of-order async results are discarded: only the latest change
applies.

## Submit, async work and server errors

`submit` marks every field touched, validates, and calls your handler only if the form is valid. Server
rejections are not validation, so the handler maps them onto the same `errors` signal the client rules
use:

```tsx
import { createForm } from '@cascivo/react'

interface Values extends Record<string, unknown> {
  username: string
  password: string
}

export const login = createForm<Values>({
  initialValues: { username: '', password: '' },
  validate: (v) => (v.username === '' ? { username: 'Username is required' } : {}),
})

interface ServerError {
  field?: keyof Values
  message: string
}

export async function submitLogin(values: Values): Promise<void> {
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(values),
  })
  if (res.ok) return
  const problem: ServerError = await res.json()
  // Same signal the client rules write to, so Field renders it the same way.
  login.errors.value = problem.field
    ? { [problem.field]: problem.message }
    : { password: problem.message }
}

export function onSubmit(): Promise<void> {
  return login.submit(submitLogin)
}
```

Writing `errors.value` replaces the map, so do it once with every message. The next `submit` clears
it and starts over. Two things follow from that:

- A thrown error in the handler is not caught: `submitting` resets, and the promise from `submit`
  rejects. Catch network failures in the handler and show them (an `Alert` above the form, or an
  `errors` entry), or let them reach an error boundary.
- Do not let the handler run twice. While `form.submitting.value` is `true`, disable the submit
  button; `Button`'s `loading` prop does that for you.

## Field wiring

`Field` clones its single child to add `id`, `aria-labelledby`, `aria-describedby`, `aria-invalid` and
`disabled`, and renders the label, the hint and the error (`role="alert"`). It owns those three, so
do not also pass `label` or `hint` to the control inside it. In dev, `Field` warns when both set one.

```tsx
import { Checkbox, Field, Input, Select } from '@cascivo/react'
import type { FormStore } from '@cascivo/react'
import { useSignals } from '@cascivo/core'

type Values = { name: string; plan: string; terms: boolean }

export function Fields({ form }: { form: FormStore<Values> }) {
  useSignals()
  const name = form.field('name')
  const plan = form.field('plan')
  const terms = form.field('terms')
  return (
    <>
      <Field label="Name" hint="As on your card" required error={name.error}>
        <Input value={name.value} onChange={(e) => name.onChange(e.target.value)} />
      </Field>
      <Field label="Plan" error={plan.error}>
        <Select
          value={plan.value}
          onChange={(e) => plan.onChange(e.target.value)}
          options={[
            { value: 'free', label: 'Free' },
            { value: 'pro', label: 'Pro' },
          ]}
        />
      </Field>
      <Field error={terms.error}>
        <Checkbox
          label="I accept the terms"
          checked={terms.value}
          onChange={(e) => terms.onChange(e.target.checked)}
        />
      </Field>
    </>
  )
}
```

Show an error only once the person has had a chance to fix it: `form.touched.value.name ? name.error :
undefined`. After a failed submit every field is touched, so every error appears.

## Reset and read state

`form.reset()` restores the initial values and clears errors and touched in one batch. `form.values`,
`form.errors`, `form.touched` and `form.submitting` are plain signals: read them in render (after
`useSignals()`), in a `useSignalEffect`, or with `.peek()` in an event handler.

## Outside React

The store has no React in it: `createForm` works anywhere `@cascivo/core` signals do. Solid islands
have their own, smaller `createForm` in `@cascivo/solid` (a `FormData` submit handler that returns
field errors, such as the parsed body of a 422); see [USING-HTMX-SOLID.md](/docs/using-htmx-solid.md).
