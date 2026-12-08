# Modal

Accessible dialog overlay using native <dialog> element

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add modal
```

Or use it from the prebuilt package without copying:

```tsx
import { Modal } from '@cascivo/react'
```

## Category

`overlay`

## Sizes

- `sm`
- `md`
- `lg`

## States

- `closed`
- `open`

## Props

| Prop           | Type                      | Required | Default | Description                                                                                                                                                                                                                                                                        |
| -------------- | ------------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open`         | `boolean`                 | no       | `false` | Whether the component is open (controlled).                                                                                                                                                                                                                                        |
| `onClose`      | `() => void`              | no       | —       | Called when the component is closed.                                                                                                                                                                                                                                               |
| `onOpenChange` | `(open: boolean) => void` | no       | —       | Called with the next open state when it changes.                                                                                                                                                                                                                                   |
| `title`        | `string`                  | no       | —       | Title text for the component.                                                                                                                                                                                                                                                      |
| `description`  | `string`                  | no       | —       | Supporting description text.                                                                                                                                                                                                                                                       |
| `size`         | `'sm' \| 'md' \| 'lg'`    | no       | `md`    | Visual size of the component (e.g. 'sm', 'md', 'lg').                                                                                                                                                                                                                              |
| `footer`       | `ReactNode`               | no       | —       | Dialog actions, rendered in a right-aligned row below the body and separated by a divider.                                                                                                                                                                                         |
| `draggable`    | `boolean`                 | no       | `false` | Allow dragging the dialog by its header                                                                                                                                                                                                                                            |
| `ai`           | `boolean \| 'generating'` | no       | `false` | AI presence: `true` gives the surface an AI-tinted edge and a soft aura, marking AI-generated content; `'generating'` adds a pulsing inner glow while AI is still producing it (stops under reduced motion). Visual only — pair it with an AiBadge so the provenance is also text. |
| `children`     | `ReactNode`               | no       | —       | Modal body content                                                                                                                                                                                                                                                                 |

## Agent actions

- `open()` → `open`
- `close()` → `onClose`

## Examples

### Basic modal

```tsx
<Modal open={isOpen} onClose={() => setIsOpen(false)} title="Confirm action">
  <p>Are you sure?</p>
</Modal>
```

## Client JavaScript

Required. The component's primary job needs client JavaScript, so do not render it from a Server Component without hydrating — even if some or all of its markup appears in the server HTML.

## Design tokens

- `--cascivo-color-surface-overlay`
- `--cascivo-color-border`
- `--cascivo-radius-modal`
- `--cascivo-shadow-xl`
- `--cascivo-focus-ring`
- `--cascivo-dialog-body-gap`

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `dialog`
- **Keyboard:** Escape, Tab, Shift+Tab

## Dependencies

- `@cascivo/core`
- `@cascivo/i18n`

## Tags

overlay, dialog, popup, ai

---

_Generated from registry v1.13.0 on 2026-12-06. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
