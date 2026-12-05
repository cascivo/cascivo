# BrightnessControl

Slider that dims the interface in steps for night-vision use, driving data-dim on the document root

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add brightness-control
```

Or use it from the prebuilt package without copying:

```tsx
import { BrightnessControl } from '@cascivo/react'
```

## Category

`inputs`

## Props

| Prop            | Type                      | Required | Default | Description                                                                            |
| --------------- | ------------------------- | -------- | ------- | -------------------------------------------------------------------------------------- |
| `value`         | `number`                  | no       | —       | The controlled dim level in percent: 40, 55, 70, 85 or 100.                            |
| `defaultValue`  | `number`                  | no       | `100`   | The initial level when uncontrolled.                                                   |
| `onValueChange` | `(value: number) => void` | no       | —       | Called with the new level in percent.                                                  |
| `apply`         | `boolean`                 | no       | `true`  | Writes the level to `data-dim` on `<html>`. Set false to drive the attribute yourself. |
| `labels`        | `BrightnessControlLabels` | no       | —       | Overrides the built-in strings (`label`, `valueText`).                                 |
| `disabled`      | `boolean`                 | no       | —       | Disables the control.                                                                  |

## Examples

### Basic

```tsx
<BrightnessControl />
```

### Persisted

```tsx
<BrightnessControl
  defaultValue={70}
  onValueChange={(v) => localStorage.setItem('dim', String(v))}
/>
```

## Client JavaScript

Required. The component's primary job needs client JavaScript, so do not render it from a Server Component without hydrating — even if some or all of its markup appears in the server HTML.

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `slider`
- **Keyboard:** ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Home, End

## Dependencies

- `@cascivo/core`
- `@cascivo/i18n`

## Tags

night, dim, brightness, theme

---

_Generated from registry v1.12.1 on 2026-12-03. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
