# CompassRose

A heading compass rose — a rotating card under a fixed lubber line (or a north-up card with a heading pointer), with degree ticks, an optional setpoint and recommended sectors.

## Install

Ships in the `@cascivo/charts` package — install it (no copy-paste):

```sh
pnpm add @cascivo/charts
```

```tsx
import { CompassRose } from '@cascivo/charts'
import '@cascivo/charts/styles.css' // bundler: automatic. Needed only for no-bundler / SSR-externalised builds, where skipping it renders the screen-reader data-table fallback visibly
```

## Category

`chart`

## Props

| Prop          | Type                                             | Required | Default      | Description                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------- | ------------------------------------------------ | -------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`       | `number`                                         | yes      | —            | Heading in degrees (read modulo 360).                                                                                                                                                                                                                                                                                                                                                         |
| `setpoint`    | `number`                                         | no       | —            | Target heading in degrees, drawn as a notch on the card.                                                                                                                                                                                                                                                                                                                                      |
| `recommended` | `{ from: number; to: number; color?: string }[]` | no       | —            | Recommended heading sectors in degrees; `to < from` wraps through north.                                                                                                                                                                                                                                                                                                                      |
| `orientation` | `'heading-up' \| 'north-up'`                     | no       | `heading-up` | `heading-up` turns the card under a fixed lubber line; `north-up` keeps north on top and turns a heading pointer.                                                                                                                                                                                                                                                                             |
| `majorStep`   | `number`                                         | no       | `30`         | Degrees between labelled ticks.                                                                                                                                                                                                                                                                                                                                                               |
| `minorStep`   | `number`                                         | no       | `10`         | Degrees between minor ticks.                                                                                                                                                                                                                                                                                                                                                                  |
| `labels`      | `Partial<CompassRoseLabels>`                     | no       | —            | Override the cardinal letters and table headings (for localisation).                                                                                                                                                                                                                                                                                                                          |
| `title`       | `string`                                         | yes      | —            | Chart title (also aria-label).                                                                                                                                                                                                                                                                                                                                                                |
| `description` | `string`                                         | no       | —            | Supporting description text.                                                                                                                                                                                                                                                                                                                                                                  |
| `width`       | `number`                                         | no       | —            | Fixed SVG width in px. ⚠ **Omit for a responsive chart** — the chart fills and tracks its container via a ResizeObserver; there is no correct pixel number in a responsive grid. A fixed width is clamped to the container (max-inline-size: 100%) so it can never overflow its card, but it also stops the chart growing. `useChartSize` is NOT needed for this — charts call it internally. |
| `height`      | `number`                                         | no       | `240`        | SVG height in px. Unlike `width`, height does NOT track the container — this is the knob you set to change the chart's aspect.                                                                                                                                                                                                                                                                |
| `className`   | `string`                                         | no       | —            | Additional CSS class names merged onto the root element.                                                                                                                                                                                                                                                                                                                                      |
| `plain`       | `boolean`                                        | no       | `false`      | Marks only — no tick labels or readout. For micro/inline charts.                                                                                                                                                                                                                                                                                                                              |

## Object types

### `InstrumentRange`

Shape of a `recommended` entry.

| Field   | Type     | Required | Description              |
| ------- | -------- | -------- | ------------------------ |
| `from`  | `number` | yes      | Start heading (degrees). |
| `to`    | `number` | yes      | End heading (degrees).   |
| `color` | `string` | no       | Sector fill.             |

### `CompassRoseLabels`

Text the compass renders.

| Field         | Type     | Required | Description |
| ------------- | -------- | -------- | ----------- |
| `north`       | `string` | yes      | —           |
| `east`        | `string` | yes      | —           |
| `south`       | `string` | yes      | —           |
| `west`        | `string` | yes      | —           |
| `heading`     | `string` | yes      | —           |
| `setpoint`    | `string` | yes      | —           |
| `deviation`   | `string` | yes      | —           |
| `recommended` | `string` | yes      | —           |

## Examples

### Autopilot heading with setpoint

```tsx
import { CompassRose } from '@cascivo/charts'

;<CompassRose title="Heading" value={352} setpoint={10} recommended={[{ from: 340, to: 20 }]} />
```

## Client JavaScript

Enhancement only. The component still does its job with JavaScript disabled — the server-rendered HTML is correct and nothing is unreachable; client JS adds polish on top.

## Design tokens

- `--cascivo-color-accent`
- `--cascivo-color-foreground`
- `--cascivo-color-foreground-muted`
- `--cascivo-color-success`
- `--cascivo-color-surface`
- `--cascivo-chart-grid`

## Accessibility

- **WCAG level:** 2.1-AA
- **ARIA role:** `img`
- **Keyboard:** Tab (focus chart)

## Dependencies

- `@cascivo/charts`

## Tags

chart, compass, heading, instrument, maritime, data-viz

---

_Generated from registry v1.13.0 on 2026-12-06. Docs track `main`; compare with https://cascivo.com/registry.json `.version`._
