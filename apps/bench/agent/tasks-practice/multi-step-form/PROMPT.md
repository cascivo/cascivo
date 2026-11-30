Build a signup wizard with three input steps, a review screen and a submit.

Each step has a heading with the step's name. Buttons are labelled `Next`, `Back` and `Submit`.

1. Heading `Account`: a text input labelled `Full name` (required) and a text input labelled `Email` (required, must look like an email address).
2. Heading `Workspace`: a text input labelled `Workspace name` (required, at least 3 characters) and a number input labelled `Seats` (required, a whole number from 1 to 50).
3. Heading `Preferences`: a checkbox labelled `Send me product updates` (optional) and a checkbox labelled `I accept the terms` (required).
4. Heading `Review`: shows every value entered, as text, with a `Back` button and a `Submit` button.

Rules:

- `Next` validates only the current step. When a field is invalid the step does not change and a visible text message appears next to the field; an empty required field says it is required.
- `Back` goes to the previous step and keeps every value already entered, including checkboxes.
- `Submit` sends `POST /api/signup` once, with the JSON body `{ "name": string, "email": string, "workspace": string, "seats": number, "updates": boolean, "acceptedTerms": true }`. The API is provided to you; do not implement it. It answers 201 with `{ "id": string }`.
- After the 201 the form is replaced by a confirmation containing the text "Signup complete" and the workspace name.
