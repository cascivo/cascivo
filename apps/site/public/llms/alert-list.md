# AlertList

Priority-sorted list of operational alerts with severity, acknowledge action and severity-aware screen-reader announcements

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add alert-list
```

Or use it from the prebuilt package without copying:

```tsx
import { AlertList } from '@cascivo/react'
```

## Category

`display`

## Props

| Prop            | Type                       | Required | Default | Description                                                                                                                                                                                                                                                     |
| --------------- | -------------------------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`         | `readonly AlertListItem[]` | yes      | —       | Alerts to show: `{ id, severity, raisedAt, title, description?, acknowledged? }`. Sorted by severity, then unacknowledged first, then newest first. Severity is `critical \| high \| medium \| low \| diagnostic`; only critical and high need acknowledgement. |
| `onSelect`      | `(id: string) => void`     | no       | —       | Called with the alert id when its row is activated.                                                                                                                                                                                                             |
| `onAcknowledge` | `(id: string) => void`     | no       | —       | Called with the alert id when Acknowledge is pressed. Omit to hide the button; unacknowledged rows still carry the non-colour cue.                                                                                                                              |
| `unackedOnly`   | `boolean`                  | no       | `false` | Show only alerts that still need acknowledgement.                                                                                                                                                                                                               |
| `labels`        | `AlertListLabels`          | no       | —       | Override the built-in strings (list label, empty text, acknowledge).                                                                                                                                                                                            |

## Object types

### `AlertListItem`

| Field          | Type                                                        | Required | Description                                                     |
| -------------- | ----------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| `id`           | `string`                                                    | yes      | Stable alert id.                                                |
| `severity`     | `'critical' \| 'high' \| 'medium' \| 'low' \| 'diagnostic'` | yes      | Priority tier; only critical and high need acknowledgement.     |
| `raisedAt`     | `number`                                                    | yes      | Epoch ms the alert was raised; newer sorts first within a tier. |
| `acknowledged` | `boolean`                                                   | no       | True once an operator acknowledged it.                          |
| `title`        | `string`                                                    | yes      | Short alert text.                                               |
| `description`  | `ReactNode`                                                 | no       | Optional detail line.                                           |

## Examples

### Acknowledge

```tsx
<AlertList
  items={[
    { id: 'a1', severity: 'critical', raisedAt: 2, title: 'Engine fire' },
    { id: 'a2', severity: 'low', raisedAt: 1, title: 'Door open' },
  ]}
  onSelect={() => {}}
  onAcknowledge={() => {}}
/>
```

### Unacknowledged only

```tsx
<AlertList
  unackedOnly
  items={[
    { id: 'a1', severity: 'critical', raisedAt: 2, title: 'Engine fire' },
    { id: 'a2', severity: 'low', raisedAt: 1, title: 'Door open' },
  ]}
  onAcknowledge={() => {}}
/>
```

## Client JavaScript

Required. The component's primary job needs client JavaScript, so do not render it from a Server Component without hydrating — even if some or all of its markup appears in the server HTML.

## Design tokens

- `--cascivo-font-sans`
- `--cascivo-font-medium`
- `--cascivo-text-xs`
- `--cascivo-text-sm`
- `--cascivo-space-1`
- `--cascivo-space-2`
- `--cascivo-space-3`
- `--cascivo-space-4`
- `--cascivo-radius-surface`
- `--cascivo-radius-full`
- `--cascivo-color-text`
- `--cascivo-color-text-muted`
- `--cascivo-color-surface`
- `--cascivo-color-border`
- `--cascivo-color-bg-subtle`
- `--cascivo-alert-critical`
- `--cascivo-alert-high`
- `--cascivo-alert-medium`
- `--cascivo-alert-low`
- `--cascivo-alert-diagnostic`
- `--cascivo-flash-phase`
- `--cascivo-flash-phase-fast`
- `--cascivo-target-min-coarse`

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `region`
- **Keyboard:** Tab, Enter, Space

## Dependencies

- `@cascivo/core`
- `@cascivo/i18n`

## Tags

alarm, alert, severity, acknowledge, operations, maritime, monitoring

---

_Generated from registry v1.14.0 on 2026-12-09. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
