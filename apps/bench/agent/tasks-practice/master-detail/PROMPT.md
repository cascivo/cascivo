Build a customer directory with a list and a detail view.

Data comes from a same-origin JSON API that is provided to you; do not implement it, and call it with `fetch`:

- `GET /api/customers` returns `[{ "id": string, "name": string, "email": string }]`, five customers.
- `GET /api/customers/:id` returns `{ "id": string, "name": string, "email": string, "notes": string }`, or status 404 with `{ "error": "not found" }` for an unknown id. `notes` is only in this response, not in the list.

Behaviour:

- The list shows each customer's name as a link.
- Selecting a customer shows a detail pane with the customer's name as a heading, their email and their notes. The list stays visible beside or above it.
- The address bar identifies the selected customer: the last path segment (or the last segment of the hash route) is the customer id, for example `/customers/c2` or `#/customers/c2`.
- Opening that address directly, or reloading the page, shows the same customer's detail.
- The browser's Back button returns to the previously selected customer.
- An unknown id shows the text "Customer not found" instead of a detail.
