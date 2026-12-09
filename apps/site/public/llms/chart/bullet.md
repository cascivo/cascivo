# Bullet

Bullet chart with background range bands, measure bar, and target tick.

## Install

Ships in the `@cascivo/charts` package — install it (no copy-paste):

```sh
pnpm add @cascivo/charts
```

```tsx
import { Bullet } from '@cascivo/charts'
import '@cascivo/charts/styles.css' // bundler: automatic. Needed only for no-bundler / SSR-externalised builds, where skipping it renders the screen-reader data-table fallback visibly
```

## Category

`chart`

## Props

| Prop          | Type                                             | Required | Default | Description                                                                                                                                                                                                                                                                                                                          |
| ------------- | ------------------------------------------------ | -------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `value`       | `number`                                         | yes      | —       | Current measure value                                                                                                                                                                                                                                                                                                                |
| `target`      | `number`                                         | yes      | —       | Target marker value                                                                                                                                                                                                                                                                                                                  |
| `ranges`      | `number[]`                                       | yes      | —       | Qualitative range breakpoints (sorted ascending)                                                                                                                                                                                                                                                                                     |
| `label`       | `string`                                         | yes      | —       | Text label for the control. Rendered on screen.                                                                                                                                                                                                                                                                                      |
| `recommended` | `{ from: number; to: number; color?: string }[]` | no       | —       | Recommended ranges (value units), drawn as a thin strip along the bottom edge.                                                                                                                                                                                                                                                       |
| `trend`       | `'up' \| 'down' \| 'steady'`                     | no       | —       | Direction the value is moving in, shown as an arrow beside the label.                                                                                                                                                                                                                                                                |
| `min`         | `number`                                         | no       | `0`     | Minimum allowed value.                                                                                                                                                                                                                                                                                                               |
| `max`         | `number`                                         | no       | —       | Domain maximum (defaults to last range)                                                                                                                                                                                                                                                                                              |
| `width`       | `number`                                         | no       | `300`   | SVG width in px. **This chart is fixed-width by default** — it is a compact, inline chart meant to sit in a table cell or beside a label, so omitting `width` gives you 300px rather than a container-filling chart. Pass a number to change it. The catalogue-wide "omit for a responsive chart" note does not apply to this chart. |
| `height`      | `number`                                         | no       | `40`    | SVG height in px. Unlike `width`, height does NOT track the container — this is the knob you set to change the chart's aspect.                                                                                                                                                                                                       |
| `className`   | `string`                                         | no       | —       | Additional CSS class names merged onto the root element.                                                                                                                                                                                                                                                                             |

## Object types

### `InstrumentRange`

Shape of a `recommended` entry.

| Field   | Type     | Required | Description                |
| ------- | -------- | -------- | -------------------------- |
| `from`  | `number` | yes      | Range start (value units). |
| `to`    | `number` | yes      | Range end (value units).   |
| `color` | `string` | no       | Range fill.                |

## Examples

### Basic bullet chart

```tsx
import { Bullet } from '@cascivo/charts'

;<Bullet value={72} target={80} ranges={[40, 70, 100]} label="Revenue %" />
```

## Client JavaScript

Enhancement only. The component still does its job with JavaScript disabled — the server-rendered HTML is correct and nothing is unreachable; client JS adds polish on top.

## Design tokens

- `--cascivo-chart-1`
- `--cascivo-gray-200`
- `--cascivo-gray-300`
- `--cascivo-gray-400`
- `--cascivo-color-success`

## Accessibility

- **WCAG level:** 2.1-AA
- **ARIA role:** `img`

## Dependencies

- `@cascivo/charts`

## Tags

chart, bullet, kpi, progress, data-viz

---

_Generated from registry v1.14.0 on 2026-12-09. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
