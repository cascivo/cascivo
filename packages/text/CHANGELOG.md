# @cascivo/text

## 1.17.0

### Patch Changes

- @cascivo/core@1.17.0

## 1.16.0

### Patch Changes

- @cascivo/core@1.16.0

## 1.15.1

### Patch Changes

- @cascivo/core@1.15.1

## 1.15.0

### Patch Changes

- @cascivo/core@1.15.0

## 1.14.0

### Patch Changes

- Updated dependencies [8afc626]
- Updated dependencies [8afc626]
  - @cascivo/core@1.14.0

## 1.13.0

### Patch Changes

- @cascivo/core@1.13.0

## 1.12.1

### Patch Changes

- @cascivo/core@1.12.1

## 1.12.0

### Patch Changes

- Updated dependencies [eaefb56]
  - @cascivo/core@1.12.0

## 1.11.0

### Patch Changes

- Updated dependencies [3668351]
- Updated dependencies [9302aa3]
  - @cascivo/core@1.11.0

## 1.10.0

### Patch Changes

- Updated dependencies [1af31ab]
  - @cascivo/core@1.10.0

## 1.9.0

### Patch Changes

- @cascivo/core@1.9.0

## 1.8.0

### Patch Changes

- @cascivo/core@1.8.0

## 1.7.0

### Patch Changes

- Updated dependencies [db3f056]
  - @cascivo/core@1.7.0

## 1.6.0

### Patch Changes

- @cascivo/core@1.6.0

## 1.5.0

### Patch Changes

- @cascivo/core@1.5.0

## 1.4.0

### Minor Changes

- f4ff5ab: Machine mode — render a cascivo UI as a Markdown document.

  New package `@cascivo/text`: `toMarkdown(html)` for a server or agent process,
  `elementToMarkdown(element)` for a live DOM subtree (reading typed values, checked boxes and
  opened disclosures), and `<TextView>` from `@cascivo/text/react` to show a React tree as its
  own text — or `useLiveMarkdown(ref)`, the hook it is built on, to show a UI beside its text.
  `@cascivo/render/text` gains `viewToMarkdown(config)` for the JSON view format.

  The serializer reads the accessibility tree — semantic elements, ARIA roles and states,
  accessible names — because class names are build-time hashes that mean nothing. A chart
  therefore serializes to a Markdown table with no chart-specific code, since `@cascivo/charts`
  already renders that table for screen readers.

  cascivo.com's landing page carries a live demo of it: the document panel is the serializer
  running in the visitor's browser against the DOM of the UI panel beside it.

  `@cascivo/docs` and `@cascivo/docspack` bake `apps/site/public/` into what they publish, so
  the new guide and the refreshed registry reach an adopter only if they ship too.

  See `docs/MACHINE-MODE.md`.

### Patch Changes

- Updated dependencies [15caa11]
- Updated dependencies [b2a3d94]
  - @cascivo/core@1.4.0
