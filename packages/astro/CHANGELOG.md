# @cascivo/astro

## 1.17.0

### Patch Changes

- @cascivo/core@1.17.0

## 1.16.0

### Patch Changes

- @cascivo/core@1.16.0

## 1.15.1

### Patch Changes

- bb9a80e: Dependencies moved to their latest stable versions (ESLint 10.17, typescript-eslint 8.76, signals-core 1.15 and in-range updates).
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

### Minor Changes

- 1af31ab: New package: `@cascivo/astro`, the Astro integration. `integrations: [react(), cascivo()]` in
  `astro.config` sets up three things on every page. First comes the cascade-layer order, with
  `vendor` at the bottom, so third-party CSS cannot beat cascivo. Then the theme stylesheet. Last,
  an inline no-flash theme script that re-applies the persisted theme after each `<ClientRouter />`
  swap. It also keeps `@cascivo/*` in the Vite graph (`vite.resolve.noExternal`), so
  server-rendered islands keep their CSS. `npx astro add @cascivo/astro` installs it.

### Patch Changes

- Updated dependencies [1af31ab]
  - @cascivo/core@1.10.0
