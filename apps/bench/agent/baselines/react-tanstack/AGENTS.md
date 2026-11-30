# Agent instructions

This is a Vite + React 19 + TypeScript app built on TanStack Router, TanStack Query,
react-hook-form with zod, and a shadcn-style component set styled with Tailwind v4. Versions
are pinned in `package.json`; do not bump them.

## Layout

- `src/main.tsx` mounts the query client and the router.
- `src/router.tsx` builds the route tree (code-based routing, no file-based plugin). Resource
  routes are added through `src/resources/index.ts`.
- `src/resources/<name>/` holds one resource: `schema.ts` (zod), `api.ts` (fetch calls),
  `hooks.ts` (query and mutation hooks), `form.tsx`, `table.tsx`, `routes.tsx`.
- `src/components/ui/` holds Button, Input, Label, Dialog, Table and the react-hook-form
  `Form` parts. Compose these; do not add another component library.
- `src/lib/http.ts` has `request<T>()`, which throws `HttpError` (with `status` and parsed
  `body`) on a non-2xx answer. `src/lib/mock-api.ts` is a development-only in-memory API,
  installed only when `VITE_MOCK_API=true`. Never import it from app code, and never ship it:
  a provided API is same-origin and must not be shadowed.

## Scaffolder

`node scripts/scaffold-crud.mjs <resource> <field:type>…` writes a complete CRUD resource and
registers its routes. Types: `string`, `email`, `number`, `boolean`, `date`, `enum(a|b)`; a
trailing `?` makes a field optional. Example:

    node scripts/scaffold-crud.mjs tickets title:string 'status:enum(open|done)' due:date?

It never overwrites without `--force`. Edit the generated files afterwards; the scaffolder is a
starting point, not a runtime.

## Conventions

- Server state lives in TanStack Query, never copied into `useState`. Invalidate the list key
  after a mutation. For an optimistic edit use `onMutate` to cancel queries, snapshot with
  `getQueryData`, and write with `setQueryData`; restore the snapshot in `onError` and
  invalidate in `onSettled`.
- Forms use `useForm` with `zodResolver(schema)` and the `Form`, `FormField`, `FormItem`,
  `FormLabel`, `FormControl`, `FormMessage` parts. Every field has a visible label, and errors
  render through `FormMessage` (role `alert`).
- A dialog is `Dialog` from `components/ui/dialog.tsx` (Radix): always give it a
  `DialogTitle`. Destructive actions ask for confirmation in a dialog with Cancel and Confirm.
- Routes are `createRoute({ getParentRoute, path, component })`. Path params are written
  `$id` and read with `useParams`. Link with `<Link to="/customers/c1">`. The selected item
  belongs in the URL so a reload and the Back button keep it.
- Multi-step flows keep every step's values in one `useForm` instance (or one object in a
  parent), so Back never loses input. Validate a step with `form.trigger([...names])`.
- Strict TypeScript is on, with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
  Do not use `any` or non-null assertions. Narrow `unknown` before use; never cast a fetched
  body you did not validate when a zod schema can parse it.
- Style with Tailwind utility classes through `cn()` from `@/lib/utils`. No inline styles, no
  CSS files beyond `src/index.css`.
- Accessibility: use real buttons and links, label every control, keep focus visible, and give
  icon-only buttons an `aria-label`.

## Patterns

Optimistic update with rollback (TanStack Query v5):

```ts
useMutation({
  mutationFn: (v: { id: string; status: string }) => patchTicket(v.id, v.status),
  onMutate: async (v) => {
    await client.cancelQueries({ queryKey: ticketKeys.all })
    const previous = client.getQueryData<Ticket[]>(ticketKeys.all)
    client.setQueryData<Ticket[]>(ticketKeys.all, (rows = []) =>
      rows.map((t) => (t.id === v.id ? { ...t, status: v.status } : t)),
    )
    return { previous }
  },
  onError: (_error, _v, context) => client.setQueryData(ticketKeys.all, context?.previous),
  onSettled: () => client.invalidateQueries({ queryKey: ticketKeys.all }),
})
```

Show the failure with `mutation.isError` in an element with `role="alert"`.

Master and detail with the selection in the URL:

```tsx
createRoute({ getParentRoute: () => parent, path: '/customers/$id', component: Detail })
function Detail() {
  const { id = '' } = useParams({ strict: false })
  const query = useQuery({ queryKey: ['customers', id], queryFn: () => getCustomer(id) })
  if (query.error instanceof HttpError && query.error.status === 404)
    return <p>Customer not found</p>
  return query.data ? <h2>{query.data.name}</h2> : null
}
```

A field that fails validation for a step: `await form.trigger(['name', 'email'])` returns
`false` and the step must not advance. Convert a number input with `valueAsNumber`.

Concurrency: when the API answers 409, read `error.body`, show the current values next to the
user's own, and let them retry with the new version; do not silently overwrite.

## Common mistakes

- Reading `useParams()` without `{ strict: false }` on an untyped router, or building a path by
  hand when `<Link to>` with a param works.
- Calling a mutation from render, or storing a query result in state and letting it go stale.
- Forgetting `noValidate` on a form that shows its own messages, so the browser's tooltip hides
  them from tests and screen readers.
- Giving a control only a placeholder: a placeholder is not a label.
- A `Dialog` without a title, or one that opens without a `DialogTrigger` or controlled `open`.
- Leaving the mock API installed: tests and the real host answer `/api/*` themselves.
- Changing `package.json` versions or adding a second form, router or query library.

## Commands

- `npm run dev` starts Vite (set `VITE_MOCK_API=true` for the in-memory API).
- `npm run build` builds; `npm run check` type-checks. Both must pass.

## Documentation

You have read-only documentation tools: Context7 (`resolve-library-id`, then `query-docs`)
for any library here, and TanStack's `llms.txt` files for Router
(https://tanstack.com/router/latest/llms.txt) and Query
(https://tanstack.com/query/latest/llms.txt). Check an API there before guessing at it; the
TanStack libraries change their signatures between minor versions.

## Definition of done

The build passes, the type check passes, every control is reachable by role and label, and the
behaviour in the task works after a full page reload.

Before you finish, run the build and the type check and fix every error they report, not only
those in files you touched. Re-read the task text against the screen: names, labels, headings
and messages must match what the task states, word for word.
