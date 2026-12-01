# Agent instructions

This is a Vite + TypeScript app built on livo (`@cascivo/livo`): TSX components on a signals
engine, a router, typed endpoints, queries, mutations and forms. It is not React. Schemas are
zod 4. Versions are pinned in `package.json`; do not bump them or add another library for these.

## Layout

- `src/main.tsx` renders the router into `#root`.
- `src/routes.ts` is the route list; keep its `// livo:imports` and `// livo:routes` markers.
- `src/resources/<name>/` holds one resource: `schema.ts` (zod), `api.ts` (endpoints),
  `list.tsx`, `detail.tsx`, `form.tsx`, `routes.ts`.
- `@cascivo/livo/ui`: Button, Input, Select, Checkbox, Textarea, Field, Alert, Badge, Card,
  Stack; `@cascivo/livo/form`: `form()`. Every export has TSDoc in its `.d.ts`; read it.

## Scaffolder

`npm run generate -- <resource> <field:type>…` writes a complete CRUD resource and registers
its routes in `src/routes.ts`. Types: `string`, `email`, `number`, `boolean`, `date`,
`enum(a|b)`; a trailing `?` makes a field optional. Example:

    npm run generate -- tickets title:string 'status:enum(open|done)' due:date?

It writes `src/resources/tickets/{schema.ts, api.ts, list.tsx, detail.tsx, form.tsx,
routes.ts}` and never overwrites without `--force`. Edit the files afterwards.

## Conventions

- A component function runs once, not on every change. Reads inside JSX, `computed()` or an
  effect re-run on their own; a read in the component body does not.
- State: `const open = signal(false)`, read and write `open.value`; derive with `computed(() => …)`.
- Control flow is components: `<Show when={x}>`, `<For each={rows}>{(row) => …}</For>`,
  `<Switch><Match when={a}>…</Match></Switch>`.
- Server data is an `endpoint<I, O>({ method, path, output: zodSchema })`. Input keys fill
  `:params`; the rest is the query string (GET/DELETE) or JSON body (POST/PUT/PATCH). Without
  `output` the result is `unknown`: parse it, do not cast.
- `query(ep, () => input)` (`query(ep)` for a `void` input) has `data`, `error`, `status`
  (`'pending' | 'success' | 'error'`), `refetch()`. `mutation(ep, { optimistic, invalidates })`
  has `run(input)`, `pending`, `error`, `reset()`.
- `query`, `mutation`, form fields and `props` are reactive getters. Never destructure them
  (`const { data } = q`, `const { id } = props`): the value freezes. Read `q.data` at the point of use.
- Forms: `form({ schema, initial, onSubmit })`. `f.field('name')` gives `value`, `error`,
  `touched` and `input` (spread it on an `<input>`: `name`, `id`, `value`, `onInput`,
  `onBlur`, aria props). Label it with `for={f.field('name').input.id}`; show `error` in a
  `role="alert"` element; put `noValidate` on the `<form>`.
- Routes: `route('/customers/:id', { component: (props) => … })`, read `props.params.id`;
  `<Link to="/customers/c1">`; `navigate('/x')` after an action. The selected item belongs in
  the URL.
- Strict TypeScript: no `any`, no non-null assertions, no casting an unvalidated body.

## Patterns

Optimistic edit; `mutation` restores what `optimistic` touched when the request fails:

```tsx
import { For, Show, endpoint, mutation, query } from '@cascivo/livo'
import { Select } from '@cascivo/livo/ui'
import { z } from 'zod'

const Ticket = z.object({ id: z.string(), title: z.string(), status: z.string() })
type T = z.infer<typeof Ticket>
const listTickets = endpoint<void, T[]>({
  method: 'GET',
  path: '/api/tickets',
  output: z.array(Ticket),
})
const patchTicket = endpoint<{ id: string; status: string }, T>({
  method: 'PATCH',
  path: '/api/tickets/:id',
  output: Ticket,
})

const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
]

function Tickets() {
  const tickets = query(listTickets)
  const save = mutation(patchTicket, {
    optimistic: (cache, v) =>
      cache.update(listTickets, undefined, (rows) =>
        rows.map((t) => (t.id === v.id ? { ...t, status: v.status } : t)),
      ),
  })
  return (
    <main>
      <Show when={save.error}>
        <p role="alert">Could not save</p>
      </Show>
      <For each={tickets.data}>
        {(t) => (
          <Select
            label={`Status for ${t.title}`}
            value={t.status}
            options={STATUSES}
            onValueChange={(status) => void save.run({ id: t.id, status }).catch(() => undefined)}
          />
        )}
      </For>
    </main>
  )
}
```

`run` rejects on failure, so catch it (`save.error` holds it too).

Master and detail, selection in the URL (`/customers` and `/customers/:id` share one page):

```tsx
import { HttpError, Show, endpoint, query, route } from '@cascivo/livo'
import { z } from 'zod'

const Customer = z.object({ id: z.string(), name: z.string() })
const getCustomer = endpoint<{ id: string }, z.infer<typeof Customer>>({
  method: 'GET',
  path: '/api/customers/:id',
  output: Customer,
})

function Detail(props: { id: string }) {
  const c = query(getCustomer, () => ({ id: props.id }))
  return (
    <section>
      <Show when={c.error instanceof HttpError && c.error.status === 404}>Customer not found</Show>
      <Show when={c.data}>{(row) => <h2>{row().name}</h2>}</Show>
    </section>
  )
}
export const customerRoutes = [
  route('/customers/:id', { component: (props) => <Detail id={props.params.id} /> }),
]
```

List rows are `<Link to={`/customers/${row.id}`}>`; Back returns to the previous customer.

A wizard step validates a subset of one form (values live in the store, so Back keeps them):

```tsx
import { Show, signal } from '@cascivo/livo'
import { form } from '@cascivo/livo/form'
import { z } from 'zod'

const Signup = z.object({ name: z.string().min(1, 'Required'), email: z.email('Invalid email') })
const step = signal(0)
const f = form({ schema: Signup, initial: { name: '', email: '' }, onSubmit: async () => {} })
const next = () => f.validate(['name', 'email']) && void (step.value += 1)
// <input type="text" {...f.field('name').input} />
// <Show when={f.field('name').error}>{(m) => <p role="alert">{m()}</p>}</Show>
```

Use `z.number({ error: 'Seats is required' })` for a number input (empty is `NaN`) and
`z.boolean().refine((v) => v, 'Required')` for a must-be-checked box (spread `.input` on
`<input type="checkbox">` too). `f.submit()` validates all fields, then calls `onSubmit`.

A 409 rejects with `ConflictError` (`current` is `unknown`: parse it), a 422 with
`ValidationError` (`errors` is `{ field: message }`); a form's `onSubmit` sends a 422 to the fields.

```ts
try {
  await save.run(input)
} catch (e) {
  if (e instanceof ConflictError) latest.value = Note.parse(e.current)
  else if (e instanceof ValidationError) f.setServerErrors(e.body)
  else throw e
}
```

## Common mistakes

- React habits. There is no `useState`, `useEffect`, `useMemo`, `useRef`; use `signal`,
  `computed`, `onMount`, `onCleanup`. Never `import 'react'`.
- `className` and `htmlFor` do not exist: write `class` and `for`.
- Don't destructure a query or props (or a mutation, form field): `const { data } = q` or
  `({ id }) => …` reads once and never updates.
- `onChange` for typing: use `onInput` (and `onValueChange` on ui components).
- `rows.map(...)` for lists, `a ? <A/> : <B/>` for branches: use `<For>`, `<Show>`.
- Copying `query.data` into a signal, or casting a response: give the endpoint an `output`.
- A rejected `run()` left unhandled, or a failure with no `role="alert"` message.

## Commands

`npm run dev` starts Vite; `npm run build` builds; `npm run check` type-checks.

## Definition of done

The build and type check pass, every control is reachable by role and label, and the
behaviour works after a full page reload. Fix every error they report, then re-read the task
text against the screen: names, labels, headings and messages must match it word for word.
