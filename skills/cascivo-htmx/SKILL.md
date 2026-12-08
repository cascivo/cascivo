---
name: cascivo-htmx
description: Build a no-React page with the npm packages @cascivo/css (stable `cv-*` markup contract), @cascivo/elements (light-DOM custom elements plus htmx glue) and htmx. Use when the user wants cascivo styling and behaviour on server-rendered HTML, htmx, or any backend (Express, Django, Rails, Go) without React or a Rust toolchain.
---

# cascivo-htmx

The server renders `cv-*` markup; `@cascivo/css` styles it; `@cascivo/elements` adds keyboard, focus and
ARIA behaviour; htmx swaps fragments. Without JS the markup still works. For the Rust server use
`cascivo-server`; for React use `cascivo-add`.

## Steps

1. Install: `npm i @cascivo/css @cascivo/elements @cascivo/themes htmx.org` (a bundler such as Vite is assumed).
2. Entry file (one import per element, no barrel; `define()` is idempotent and registers the tag):

   ```ts
   import '@cascivo/themes/light-dark.css' // tokens + light and dark; './all.css' only for a theme picker
   import '@cascivo/css/cascivo.css' // every unit, or one: '@cascivo/css/button.css'
   import '@cascivo/elements/elements.css' // the element CSS
   import { define as tabs } from '@cascivo/elements/tabs'
   import { define as menu } from '@cascivo/elements/menu'
   import { define as dialog } from '@cascivo/elements/dialog'
   import { define as toaster } from '@cascivo/elements/toaster'
   import '@cascivo/elements/htmx' // glue: installs itself on import, no define()
   import 'htmx.org'

   for (const define of [tabs, menu, dialog, toaster]) define()
   ```

3. Theme: set `data-theme="<name>"` on `<html>` (or any container; themes nest). The name must match a
   theme whose CSS you imported. `<cv-theme>` (`@cascivo/elements/theme`) switches it at runtime and
   persists it.
4. Markup: root class `cv-<unit>-<unit>` (alias `cv-<unit>`), parts `cv-<unit>-<part>`, variants and
   states as `data-*` attributes, never extra classes: `<button class="cv-button-button" data-variant="primary">`.
   Look up exact parts and values in `@cascivo/css/contract.json` (`units.<unit>.anatomy`) or
   `docs/CONTRACT.md`; do not guess class names. In TS, `import { classes as c } from '@cascivo/css'`
   gives typed names (`c.button.label`).
5. Wrap the server markup of an interactive unit in its element; the element reads the markup already
   inside it. Attributes and events of every element: `@cascivo/elements/custom-elements.json`.
6. Own CSS goes inside an `@layer` (cascivo's rules are in `@layer cascivo.component`); style with
   `--cascivo-*` tokens.

## Elements

| Tag                                                                                                                   | Event (bubbles, `detail`)                                | Notes                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `<cv-tabs>`                                                                                                           | `cv-value-change` (`value`)                              | arrows, Home, End; `activation="manual"`                                                              |
| `<cv-menu>`                                                                                                           | `cv-select` (`value`)                                    | wraps `[aria-haspopup="menu"]` button + `[role="menu"][popover]`                                      |
| `<cv-dialog>`                                                                                                         | `cv-open`, `cv-close`                                    | native `<dialog>`; open with `[data-cv-dialog-open="<id>"]`, close with `[data-cv-dialog-close]`      |
| `<cv-toaster id="cv-toaster">`                                                                                        | `cv-toast-dismiss`                                       | `duration` ms, default 5000                                                                           |
| `<cv-form>`                                                                                                           |                                                          | wraps a server-rendered `<form>`; client-side error markup, blocks double submit, focuses first error |
| `<cv-combobox>` `<cv-date-picker>`                                                                                    |                                                          | form-associated                                                                                       |
| `<cv-theme>` `<cv-drawer>` `<cv-command-menu>` `<cv-tooltip>` `<cv-multi-select>` `<cv-tags-input>` `<cv-data-table>` | `cv-theme-change`, `cv-sort`, `cv-selection-change`, ... | see the manifest                                                                                      |

## htmx and swaps

- Elements repair themselves after a swap or morph (a MutationObserver re-renders), so no manual re-init.
  Give interactive elements a stable `id`: with an Idiomorph morph the node is then reused and keeps state.
- Do not call `define()` again after a swap; it only runs once per tag.
- The glue (`@cascivo/elements/htmx`) does only this: after `htmx:afterSettle`, if focus fell to `<body>` it
  moves it to the previously focused id, else the first focusable in the target, else `<main>`;
  `cv-dialog-close` (e.g. `HX-Trigger`) closes the enclosing or every open `<cv-dialog>`;
  `HX-Trigger: {"cv-toast": [{"kind": "...", "message": "..."}]}` calls `.add()` on the page's `<cv-toaster>`
  (entries without a string `message` are ignored); with a global `Idiomorph`, the focused field keeps
  its typed value across a morph.
- Budget: each element at most 3 KB gzip, page cascivo JS at most 15 KB (htmx not counted).

## Example

```html
<html lang="en" data-theme="light">
  <body>
    <main id="main">
      <cv-tabs id="sections">
        <div class="cv-tabs-tabs">
          <div role="tablist" class="cv-tabs-list" aria-label="Sections">
            <button
              type="button"
              role="tab"
              id="t-a"
              aria-selected="true"
              aria-controls="p-a"
              data-value="a"
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              id="t-b"
              aria-selected="false"
              aria-controls="p-b"
              data-value="b"
            >
              Activity
            </button>
          </div>
          <div role="tabpanel" id="p-a" aria-labelledby="t-a">
            <div id="stats" class="cv-card-card">
              <div class="cv-card-content">Loaded server-side</div>
            </div>
            <button
              class="cv-button-button"
              data-variant="primary"
              hx-get="/stats"
              hx-target="#stats"
              hx-swap="outerHTML"
            >
              <span class="cv-button-label">Refresh</span>
            </button>
          </div>
          <div role="tabpanel" id="p-b" aria-labelledby="t-b" hidden>Activity body</div>
        </div>
      </cv-tabs>
      <cv-toaster id="cv-toaster"></cv-toaster>
    </main>
    <script type="module" src="/assets/entry.js"></script>
  </body>
</html>
```

`GET /stats` returns just `<div id="stats" class="cv-card-card">...</div>`. To toast from a handler, add the
response header `HX-Trigger: {"cv-toast":[{"kind":"success","message":"Saved"}]}`.

## Checks

- Verify every class and `data-*` value against `contract.json`; unknown names style nothing.
- Keep ids stable across fragments; run the page without JS once to confirm the markup alone works.
- Runnable reference: `apps/examples/solid-htmx` and `apps/examples/track-lite-htmx` in the cascivo repo;
  guide `docs/USING-CASCIVO-SERVER.md`.
