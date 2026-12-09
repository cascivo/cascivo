<!--
  Generated from docs/ — do not edit here; run `pnpm regen`.
  Canonical: https://cascivo.com/docs/data-table-server.md
  registry v1.14.0 · generated 2026-12-09
-->

# DataTable with server data

`DataTable` sorts, searches, filters and pages in the browser by default. For a table too large to
send whole, one prop hands all four to your server: `server`. The table then renders the `rows` you
give it as the current page, verbatim, and tells you whenever the page it is showing should change.

All of it is exported from `@cascivo/react`.

## The contract

```text
server={{ totalItems, onQueryChange }}
```

- `onQueryChange(query)` receives `{ sort, search, filters, page, pageSize }` whenever any of them
  changes: a header click, the search box, a column filter, a page turn, a new page size. It does
  not fire on mount: the rows you pass for the first render are the first page.
- `totalItems` is the row count across every page. It drives the pager and the "1-50 of 1,204" label.
  Omit it and the table cannot know how many pages exist.
- `page` is 1-based. A filter or search change resets it to 1 before your callback runs, so you never
  see a stale page number alongside a new filter.
- `pagination={{ pageSize }}` still sets the page size and shows the pager; with `server` it does not
  slice `rows`.

Client-side sort, search, filters and paging all stop at once. The table never reorders the rows
you give it, so the order your server returns is the order on screen.

## A complete example

The table is controlled by the rows and total you hold, so the loader is ordinary state plus one
fetch. Keep the request in a ref-free closure: `onQueryChange` is read through a ref, so a new
function each render does not re-trigger the table.

```tsx
import { DataTable } from '@cascivo/react'
import type { Column, TableQuery } from '@cascivo/react'
import { useSignalState } from '@cascivo/core'

interface Order {
  id: string
  customer: string
  total: number
  status: string
}

interface Page {
  rows: Order[]
  total: number
}

const columns: Column<Order>[] = [
  { key: 'id', header: 'Order', sortable: true },
  { key: 'customer', header: 'Customer', sortable: true, filter: 'text' },
  { key: 'total', header: 'Total', sortable: true, align: 'end', filter: 'range' },
  { key: 'status', header: 'Status', filter: 'select' },
]

function toSearchParams(q: TableQuery): URLSearchParams {
  const params = new URLSearchParams({
    page: String(q.page),
    pageSize: String(q.pageSize),
    search: q.search,
  })
  if (q.sort) params.set('sort', `${q.sort.key}:${q.sort.direction}`)
  for (const [key, filter] of Object.entries(q.filters)) {
    if (filter.kind === 'text') params.set(`f.${key}`, filter.value)
    else if (filter.kind === 'select') params.set(`f.${key}`, filter.values.join(','))
    else params.set(`f.${key}`, `${filter.min ?? ''}..${filter.max ?? ''}`)
  }
  return params
}

export function OrdersTable({ initial }: { initial: Page }) {
  const [rows, setRows] = useSignalState<Order[]>(initial.rows)
  const [total, setTotal] = useSignalState(initial.total)
  const [loading, setLoading] = useSignalState(false)
  const [failed, setFailed] = useSignalState<string | undefined>(undefined)

  async function load(query: TableQuery): Promise<void> {
    setLoading(true)
    setFailed(undefined)
    try {
      const res = await fetch(`/api/orders?${toSearchParams(query)}`)
      if (!res.ok) throw new Error(`The server answered ${res.status}`)
      const page: Page = await res.json()
      setRows(page.rows)
      setTotal(page.total)
    } catch (error) {
      setFailed(error instanceof Error ? error.message : 'Could not load orders')
    } finally {
      setLoading(false)
    }
  }

  return (
    <DataTable
      columns={columns}
      rows={rows.value}
      getRowId={(r) => r.id}
      searchable
      pagination={{ pageSize: 50 }}
      server={{ totalItems: total.value, onQueryChange: (q) => void load(q) }}
      loading={loading.value}
      emptyState={failed.value ?? 'No orders yet'}
      ariaLabel="Orders"
    />
  )
}
```

`initial` is the first page, fetched where you render the route (a loader, a server component, a
`prefetch`). That is why the table does not call you on mount.

## Loading

`loading` swaps the body for skeleton rows and sets `aria-busy` on the table. The header, toolbar
and pager stay, so a sort click does not jump the layout. Set it before the request and clear it in
`finally`, as above.

Stale responses are yours to discard. If a person types in the search box quickly, two requests are
in flight and the slower one can arrive last. Abort the previous one:

```tsx
import type { TableQuery } from '@cascivo/react'

let inflight: AbortController | undefined

export async function fetchPage(query: TableQuery): Promise<unknown> {
  inflight?.abort()
  inflight = new AbortController()
  const res = await fetch(
    `/api/orders?page=${query.page}&search=${encodeURIComponent(query.search)}`,
    {
      signal: inflight.signal,
    },
  )
  return res.json()
}
```

An aborted `fetch` rejects with an `AbortError`; ignore that one in your `catch` and let the newer
request own `loading`.

## Errors and empty states

`DataTable` has no error state of its own, because a failed request is not a table state. Two places
fit:

- Keep the last good rows and show the message above the table (an `Alert`), with a retry button that
  calls your loader again with the same query.
- Or pass the message as `emptyState` as the example does, which replaces "no data" when there are
  no rows and no query.

`noResultsState` is separate. In server mode the table shows it (or its own "no results" text) when
the page is empty while a search or a filter is active, and shows `emptyState` when it is empty with
neither. So an empty page under a search needs no extra code, and a failed request is the case to
handle yourself: while a search is active the message in `emptyState` would be hidden behind the
no-results text, so show errors above the table when a query is set.

## Keeping the query in the URL

`TableQuery` is plain data, so it round-trips through search params. Read it in your route loader to
render the first page on the server, and write it back on each `onQueryChange` so a reload, a shared
link and the back button all land on the same page. Controlled `sort`, `filters` and
`pagination.page` props take the values you parsed; the callbacks (`onSortChange`,
`onFiltersChange`, `pagination.onPageChange`) report the changes.
