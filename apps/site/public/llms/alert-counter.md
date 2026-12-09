# AlertCounter

Compact per-severity alert tally with one accessible summary label

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add alert-counter
```

Or use it from the prebuilt package without copying:

```tsx
import { AlertCounter } from '@cascivo/react'
```

## Category

`display`

## Props

| Prop    | Type                     | Required | Default | Description                                                                                                                                                         |
| ------- | ------------------------ | -------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items` | `readonly AlertRecord[]` | yes      | —       | Alerts to count: `{ id, severity, raisedAt, acknowledged? }`. Each non-empty severity shows its count; unacknowledged critical/high dots flash on the shared clock. |

## Object types

### `AlertRecord`

| Field          | Type                                                        | Required | Description                                                     |
| -------------- | ----------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| `id`           | `string`                                                    | yes      | Stable alert id.                                                |
| `severity`     | `'critical' \| 'high' \| 'medium' \| 'low' \| 'diagnostic'` | yes      | Priority tier; only critical and high need acknowledgement.     |
| `raisedAt`     | `number`                                                    | yes      | Epoch ms the alert was raised; newer sorts first within a tier. |
| `acknowledged` | `boolean`                                                   | no       | True once an operator acknowledged it.                          |

## Examples

### Header tally

```tsx
<AlertCounter
  items={[
    { id: 'a1', severity: 'critical', raisedAt: 2 },
    { id: 'a2', severity: 'low', raisedAt: 1 },
  ]}
/>
```

## Client JavaScript

None. Renders complete and correct with JavaScript disabled, and can be rendered directly from a React Server Component without hydrating.

## Design tokens

- `--cascivo-font-sans`
- `--cascivo-text-sm`
- `--cascivo-space-1`
- `--cascivo-space-3`
- `--cascivo-radius-full`
- `--cascivo-color-text`
- `--cascivo-alert-critical`
- `--cascivo-alert-high`
- `--cascivo-alert-medium`
- `--cascivo-alert-low`
- `--cascivo-alert-diagnostic`
- `--cascivo-flash-phase`
- `--cascivo-flash-phase-fast`

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `img`

## Dependencies

- `@cascivo/core`

## Tags

alarm, alert, severity, count, operations, maritime, monitoring

---

_Generated from registry v1.14.0 on 2026-12-09. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
