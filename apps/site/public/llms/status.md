# Status

Colored dot with a label communicating the state of a system or entity

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add status
```

Or use it from the prebuilt package without copying:

```tsx
import { Status } from '@cascivo/react'
```

## Category

`display`

## Variants

- `success`
- `warning`
- `error`
- `info`
- `neutral`
- `new`

## Props

| Prop       | Type                                                                                                          | Required | Default   | Description                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------- | -------- | --------- | ---------------------------------------------------------------------------------------------------------------------- |
| `status`   | `'neutral' \| 'info' \| 'success' \| 'warning' \| 'danger' \| 'destructive' \| 'error' \| 'default' \| 'new'` | no       | `neutral` | Status state. `new` is the unread dot: it paints with the theme spark (lime in graphite) instead of a severity colour. |
| `pulse`    | `boolean`                                                                                                     | no       | `false`   | Pulses the dot — gated behind prefers-reduced-motion: no-preference                                                    |
| `children` | `ReactNode`                                                                                                   | no       | —         | Status label                                                                                                           |

## Examples

### Default

```tsx
<Status>Unknown</Status>
```

### Success

```tsx
<Status status="success">Operational</Status>
```

### Pulsing

The pulse animation respects prefers-reduced-motion

```tsx
<Status status="info" pulse>
  Deploying
</Status>
```

### Unread

The spark dot for "new"; lime with an edge ring in the graphite theme

```tsx
<Status status="new">3 new</Status>
```

## Client JavaScript

None. Renders complete and correct with JavaScript disabled, and can be rendered directly from a React Server Component without hydrating.

## Design tokens

- `--cascivo-color-success`
- `--cascivo-color-warning`
- `--cascivo-color-error`
- `--cascivo-color-info`
- `--cascivo-color-text-muted`
- `--cascivo-color-text`
- `--cascivo-radius-full`

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `none`

## Dependencies

- `@cascivo/core`

## Tags

status, indicator, dot, badge

---

_Generated from registry v1.15.1 on 2026-12-18. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
