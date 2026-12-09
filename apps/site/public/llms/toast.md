# Toast

Transient notification surfaced via the useToast hook

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add toast
```

Or use it from the prebuilt package without copying:

```tsx
import { ToastProvider, useToast } from '@cascivo/react'
```

## Category

`overlay`

## Variants

- `default`
- `info`
- `success`
- `warning`
- `destructive`

## States

- `visible`
- `dismissing`
- `gone`

## Props

| Prop          | Type                                                                                                 | Required | Default   | Description                                                                                                                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------- | -------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`       | `string`                                                                                             | yes      | —         | Title text for the component.                                                                                                                                                                                                                                                    |
| `description` | `string`                                                                                             | no       | —         | Supporting description text.                                                                                                                                                                                                                                                     |
| `variant`     | `'neutral' \| 'info' \| 'success' \| 'warning' \| 'danger' \| 'destructive' \| 'error' \| 'default'` | no       | `default` | Severity tone. Accepts the catalog-wide `Tone` vocabulary (`neutral \| info \| success \| warning \| danger`) plus the historical spellings `default` (→ neutral) and `destructive`/`error` (→ danger). Sets the icon and the accent colour; `danger` escalates to role="alert". |
| `duration`    | `number`                                                                                             | no       | `5000`    | How long (ms) the toast stays visible before auto-dismiss.                                                                                                                                                                                                                       |

## Examples

### Trigger

```tsx
const { toast } = useToast()
toast({ title: 'Saved', variant: 'success' })
```

## Client JavaScript

Required. The component's primary job needs client JavaScript, so do not render it from a Server Component without hydrating — even if some or all of its markup appears in the server HTML.

## Design tokens

- `--cascivo-color-surface-overlay`
- `--cascivo-color-info`
- `--cascivo-color-success`
- `--cascivo-color-warning`
- `--cascivo-color-destructive`
- `--cascivo-radius-md`
- `--cascivo-z-toast`

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `status`
- **Keyboard:** Tab

## Dependencies

- `@cascivo/core`
- `@cascivo/i18n`

## Tags

overlay, notification, feedback

---

_Generated from registry v1.14.0 on 2026-12-09. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
