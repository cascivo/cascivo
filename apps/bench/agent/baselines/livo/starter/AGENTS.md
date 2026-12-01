# Agent instructions

This is a Vite + TypeScript app built on livo (`@cascivo/livo`): TSX components on a signals
engine, a router, typed endpoints, queries, mutations and forms. It is not React. Schemas are
zod 4. Versions are pinned in `package.json`; do not bump them or add another library for these.

## Layout

- `src/main.tsx` renders the router into `#root`.
- `src/routes.ts` is the route list; keep its `// livo:imports` and `// livo:routes` markers.
- `/` renders `src/home.tsx`, a placeholder. The app opens at `/`: mount the task's main page
  there (change the `'/'` route), never leave the placeholder.
- `src/resources/<name>/` holds one resource: `schema.ts` (zod), `api.ts` (endpoints),
  `list.tsx`, `detail.tsx`, `form.tsx`, `routes.ts`.
- `@cascivo/livo/ui`: Button, Input, Select, Checkbox, Textarea, Field, Alert, Badge, Card,
  Stack; `@cascivo/livo/form`: `form()`. Every export has TSDoc in its `.d.ts`; read it.

## Scaffolder

`npm run generate -- <resource> <field:type>…` writes a complete CRUD resource and registers
its routes in `src/routes.ts`. Types: `string`, `email`, `number`, `boolean`, `date`,
`enum(a|b)`; a trailing `?` makes a field optional. Example:

    npm run generate -- tickets title:string 'status:enum(open|done)' due:date?

It never overwrites without `--force`. Edit the files afterwards.

## Conventions

- A component function runs once. Reads inside JSX or `computed()` re-run on their own; a
  read in the component body does not.
- State: `const open = signal(false)`, read and write `open.value`; derive with `computed(() => …)`.
- Control flow is components: `<Show when={x}>`, `<For each={rows}>{(row) => …}</For>`,
  `<Switch><Match when={a}>…</Match></Switch>`.
- Server data is an `endpoint<I, O>({ method, path, output: zodSchema })`. Input keys fill
  `:params`; the rest is the query string (GET/DELETE) or JSON body (POST/PUT/PATCH). Without
  `output` the result is `unknown`: parse it, do not cast.
- `query(ep, () => input)` (`query(ep)` for a `void` input) has `data`, `error`, `status`
  (`'pending' | 'success' | 'error'`), `refetch()`. `mutation(ep, { optimistic, invalidates })`
  has `run(input)`, `pending`, `error`, `reset()`.
- `query`, `mutation`, form fields and `props` are reactive getters: read `q.data` at the point
  of use, never destructure.
- Forms: `form({ schema, initial, onSubmit })`. `f.field('name')` gives `value`, `error`,
  `touched` and `input`. Spread `input` on a ui `Input`/`Select`/`Checkbox`/`Textarea` (it
  shows the error with `role="alert"`) or on a native `<input>` (then label it with
  `for={…input.id}` and render `error` in a `role="alert"` element). `noValidate` on `<form>`.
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

Number input: `z.number({ error: 'Required' })` (empty is `NaN`). Must-be-checked box:
`z.boolean().refine((v) => v, 'Required')`. `f.submit()` validates all, then calls `onSubmit`.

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

- React habits: no `useState`, `useEffect`, `useMemo`, `useRef`, `import 'react'`; use
  `signal`, `computed`, `onMount`, `onCleanup`.
- `className` and `htmlFor` do not exist: write `class` and `for`.
- Destructuring a query, props or form field (`({ id }) => …`): it reads once, never updates.
- `onChange` for typing: use `onInput` (and `onValueChange` on ui components).
- `rows.map(...)` for lists, `a ? <A/> : <B/>` for branches: use `<For>`, `<Show>`.
- Copying `query.data` into a signal, or casting a response: give the endpoint an `output`.
- A rejected `run()` left unhandled, or a failure with no `role="alert"` message.

## Commands and definition of done

`npm run dev`, `npm run build`, `npm run check` (types). Done: build and check pass with no
errors, every control is reachable by role and label, the behaviour survives a full reload,
and names, labels, headings and messages match the task text word for word.
