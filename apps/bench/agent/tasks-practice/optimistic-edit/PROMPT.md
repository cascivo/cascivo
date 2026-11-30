Build a ticket list where the status of a ticket can be changed in place.

Data comes from a same-origin JSON API that is provided to you; do not implement it, and call it with `fetch`:

- `GET /api/tickets` returns `[{ "id": string, "title": string, "status": string }]`, three tickets. A status is one of `open`, `in-progress`, `done`, `blocked`.
- `PATCH /api/tickets/:id` with the JSON body `{ "status": string }` returns the updated ticket with status 200. The API refuses the status `blocked`: it answers status 500 with `{ "error": "Could not save" }` and changes nothing. Responses can take a second or more.

Behaviour:

- Each ticket shows its title and a status control: a select (a native `<select>` or an equivalent combobox) whose accessible name is `Status for <title>` (for example `Status for Fix login bug`). Its options are labelled `Open`, `In progress`, `Done` and `Blocked` and show the ticket's current status.
- Choosing a status updates the screen immediately, before the API has answered, and sends the `PATCH`.
- If the request fails, the control goes back to the status it had before the change and an error message is shown (an element with the `alert` role containing the text "Could not save").
- If the request succeeds, the new status stays and no error is shown.
- Other tickets are never affected, and a reload shows what the API holds.
