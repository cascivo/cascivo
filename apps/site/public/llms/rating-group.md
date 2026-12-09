# RatingGroup

Star rating input with accessible radio group pattern

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add rating-group
```

Or use it from the prebuilt package without copying:

```tsx
import { RatingGroup } from '@cascivo/react'
```

## Category

`inputs`

## Sizes

- `sm`
- `md`
- `lg`

## States

- `idle`
- `disabled`
- `readOnly`

## Props

| Prop            | Type                   | Required | Default | Description                                                        |
| --------------- | ---------------------- | -------- | ------- | ------------------------------------------------------------------ |
| `value`         | `number`               | no       | —       | The controlled value.                                              |
| `defaultValue`  | `number`               | no       | `0`     | Initial value when uncontrolled (no `value`). Read once, at mount. |
| `onValueChange` | `(v: number) => void`  | no       | —       | Called with the new value when it changes.                         |
| `max`           | `number`               | no       | `5`     | Maximum allowed value.                                             |
| `size`          | `'sm' \| 'md' \| 'lg'` | no       | `md`    | Visual size of the component (e.g. 'sm', 'md', 'lg').              |
| `disabled`      | `boolean`              | no       | `false` | When true, disables the control and removes it from the tab order. |
| `readOnly`      | `boolean`              | no       | `false` | When true, the value is shown but cannot be edited.                |
| `labels`        | `RatingGroupLabels`    | no       | —       | Overrides for the component’s user-visible strings (i18n).         |

## Examples

### Basic

```tsx
<RatingGroup value={3} onValueChange={() => {}} />
```

### Read only

```tsx
<RatingGroup value={4} readOnly />
```

## Client JavaScript

Required. The component's primary job needs client JavaScript, so do not render it from a Server Component without hydrating — even if some or all of its markup appears in the server HTML.

## Design tokens

- `--cascivo-color-warning`
- `--cascivo-color-border-strong`
- `--cascivo-color-accent`
- `--cascivo-radius-sm`

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `radiogroup`
- **Keyboard:** Tab, Space, Enter

## Dependencies

- `@cascivo/core`

## Tags

form, rating, stars, input, feedback

---

_Generated from registry v1.14.0 on 2026-12-09. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
