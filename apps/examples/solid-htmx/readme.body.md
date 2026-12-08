A complete no-React page: an axum server (`cascivo-server`) renders the `@cascivo/css` markup, htmx swaps
fragments, `@cascivo/elements` adds the behaviour, and one Solid island (`SaveBar`) holds client state.
Guide: [USING-HTMX-SOLID.md](../../../docs/USING-HTMX-SOLID.md); the markup contract:
[CONTRACT.md](../../../docs/CONTRACT.md).

## Run

```sh
pnpm --filter @cascivo/example-solid-htmx build   # writes dist/assets/{island,htmx,elements}.{js,css}
cd apps/examples/solid-htmx/server && cargo run   # serves the page and the fragments
cargo test                                          # the server's route tests
```

The build uses fixed output names because the server links `/assets/island.{js,css}` and the page loads
the other two bundles by name.

## Layout

| Path              | What                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `server/`         | The axum app: templates in `server/templates`, routes in `server/src`, tests in `server/tests`.                                    |
| `src/island.tsx`  | The Solid island. It reads class names from `@cascivo/css`'s typed `classes`.                                                      |
| `src/elements.ts` | Registers the five custom elements the markup uses (`cv-dialog`, `cv-form`, `cv-menu`, `cv-tabs`, `cv-toaster`) and the htmx glue. |
| `src/htmx.ts`     | htmx and its SSE extension, in their own file so cascivo's JS can be budgeted without them.                                        |

## Per-unit CSS

The example imports the CSS of the units it uses, not `@cascivo/css/cascivo.css` (every unit). With
`cascivo.css` the page's stylesheet was 55.6 KB gzip; with per-unit imports it is 15.3 KB (measured on
`dist/island.css`, which includes the light theme and `elements.css`). The recipe:

1. Find the units the markup uses: every `cv-<unit>-<part>` class in the templates is a unit, and the
   elements pull in their own (`@cascivo/elements/elements.css` already carries the CSS of the
   element units).
2. Import one file per unit, after the theme, in the entry that owns the island:

   ```ts
   import '@cascivo/themes/light.css'
   import '@cascivo/css/button.css'
   import '@cascivo/css/badge.css'
   import '@cascivo/css/card.css'
   ```

3. Add a unit when you add markup that uses it. A missing unit shows up as an unstyled element, not an
   error, so check the page after changing a template.
