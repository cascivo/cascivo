# InlineLoading

Compact inline status indicator that pairs a label with a loading, success, or error state

## Install

Copy-paste the source (you own and can edit it):

```bash
npx cascivo add inline-loading
```

Or use it from the prebuilt package without copying:

```tsx
import { InlineLoading } from '@cascivo/react'
```

## Category

`feedback`

## States

- `inactive`
- `active`
- `finished`
- `error`

## Props

| Prop     | Type                                                                                                    | Required | Default | Description                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status` | `'pending' \| 'active' \| 'complete' \| 'error' \| 'current' \| 'upcoming' \| 'inactive' \| 'finished'` | yes      | —       | Where the work is, in the `Progress` vocabulary (`current` → active, `upcoming` → pending); `inactive` (= pending) and `finished` (= complete) are historical aliases. |
| `label`  | `ReactNode`                                                                                             | no       | —       | Text label for the control. Rendered on screen.                                                                                                                        |
| `labels` | `{ active?: string; finished?: string; error?: string }`                                                | no       | —       | Overrides for the component’s user-visible strings (i18n).                                                                                                             |

## Examples

### Active

```tsx
<InlineLoading status="active" />
```

### Finished

```tsx
<InlineLoading status="finished" label="Saved" />
```

### Error

```tsx
<InlineLoading status="error" label="Save failed" />
```

## Client JavaScript

None. Renders complete and correct with JavaScript disabled, and can be rendered directly from a React Server Component without hydrating.

## Design tokens

- `--cascivo-color-text`
- `--cascivo-color-text-muted`
- `--cascivo-color-success`
- `--cascivo-color-destructive`
- `--cascivo-motion-enter`

## Accessibility

- **WCAG level:** 2.2-AA
- **ARIA role:** `status`

## Dependencies

- `@cascivo/core`
- `@cascivo/i18n`

## Tags

loading, status, progress, feedback, spinner

---

_Generated from registry v1.14.0 on 2026-12-09. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
