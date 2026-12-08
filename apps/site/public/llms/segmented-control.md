# SegmentedControl

Mutually exclusive toggle group

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add segmented-control
```

Or use it from the prebuilt package without copying:

```tsx
import { SegmentedControl } from '@cascivo/react'
```

## Category

`inputs`

## Sizes

- `sm`
- `md`
- `lg`

## States

- `idle`
- `selected`
- `disabled`

## Props

| Prop            | Type                       | Required | Default | Description                                                                                                                                                                  |
| --------------- | -------------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options`       | `SegmentedControlOption[]` | yes      | —       | The selectable options.                                                                                                                                                      |
| `value`         | `string`                   | no       | —       | The controlled value.                                                                                                                                                        |
| `defaultValue`  | `string`                   | no       | —       | Initial value when uncontrolled (no `value`). Read once, at mount.                                                                                                           |
| `onValueChange` | `(v: string) => void`      | no       | —       | Called with the new value when it changes.                                                                                                                                   |
| `size`          | `'sm' \| 'md' \| 'lg'`     | no       | `md`    | Visual size of the component (e.g. 'sm', 'md', 'lg').                                                                                                                        |
| `disabled`      | `boolean`                  | no       | `false` | When true, disables the control and removes it from the tab order.                                                                                                           |
| `ariaLabel`     | `string`                   | no       | —       | Accessible name for the group. Invisible — it names the role="group" and renders nothing. The raw DOM `aria-label` still wins over this. Not rendered — screen readers only. |
| `label`         | `string`                   | no       | —       | Alias of `ariaLabel` — same invisible accessible name, the other spelling. Not rendered. Not rendered — screen readers only.                                                 |

## Examples

### Basic

```tsx
<SegmentedControl
  options={[
    { label: 'Day', value: 'day' },
    { label: 'Week', value: 'week' },
    { label: 'Month', value: 'month' },
  ]}
  value="day"
  onValueChange={() => {}}
/>
```

## Client JavaScript

Required. The component's primary job needs client JavaScript, so do not render it from a Server Component without hydrating — even if some or all of its markup appears in the server HTML.

## Design tokens

- `--cascivo-color-bg-subtle`
- `--cascivo-color-border`
- `--cascivo-color-surface`
- `--cascivo-color-text`
- `--cascivo-radius-md`
- `--cascivo-radius-sm`
- `--cascivo-shadow-sm`

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `group`
- **Keyboard:** ArrowLeft, ArrowRight

## Dependencies

- `@cascivo/core`

## Tags

form, toggle, group, segmented, input

---

_Generated from registry v1.13.0 on 2026-12-06. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
