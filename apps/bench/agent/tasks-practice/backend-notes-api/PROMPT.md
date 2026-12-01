Build a small notes HTTP API. It serves JSON on the port the host gives you in `PORT`, keeps notes in memory, and needs no authentication.

A note is `{ "id": string, "title": string, "body": string, "version": number }`. `id` is assigned by the server; `version` starts at 1 and goes up by 1 on every successful update.

Endpoints:

- `POST /notes` with `{ "title": string, "body": string }` creates a note and answers 201 with the note and the header `ETag: "<version>"`.
- `GET /notes/:id` answers 200 with the note and the header `ETag: "<version>"`, or 404 with `{ "error": "not found" }`.
- `GET /notes?page=<n>&pageSize=<m>` answers 200 with `{ "items": Note[], "page": number, "pageSize": number, "total": number }`. Notes are in creation order; `page` starts at 1 and defaults to 1; `pageSize` defaults to 10 and may be 1 to 50. A page past the last one has empty `items`.
- `PUT /notes/:id` with `{ "title": string, "body": string }` replaces the note. The request must carry `If-Match: "<version>"` with the version the client last saw. It answers 200 with the updated note and the new `ETag`.
- `DELETE /notes/:id` with the same `If-Match` header answers 204 with no body, after which `GET /notes/:id` is 404.

Validation: `title` is a string of 1 to 100 characters and `body` is a string of at most 2000 characters. An invalid body answers 422 with `{ "errors": { "<field>": "<message>" } }` listing every invalid field by name, and changes nothing. A `pageSize` outside 1 to 50 or a `page` below 1 also answers 422, with the field name (`pageSize` or `page`) in `errors`.

Errors, in the order they are checked for `PUT` and `DELETE`: an unknown id is 404; a missing `If-Match` is 428 with `{ "error": "if-match required" }`; an `If-Match` that is not the note's current version is 409 with `{ "error": "version conflict", "current": Note }` and changes nothing; an invalid body is 422. A request body that is not valid JSON is 400 with `{ "error": "bad json" }`.
