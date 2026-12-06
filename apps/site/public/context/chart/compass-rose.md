# CompassRose

**Category:** chart  
**Description:** A heading compass rose — a rotating card under a fixed lubber line (or a north-up card with a heading pointer), with degree ticks, an optional setpoint and recommended sectors.

## When to use

- A heading or bearing that wraps at 360°
- Showing a heading against a target heading or a recommended sector

## When NOT to use

- A linear value against a range — use Gauge
- Several directional magnitudes — use Polar

## Related components

- **Gauge** (alternative): Use a gauge for a bounded linear value

## Accessibility rationale

Renders with role="img"; heading, setpoint, deviation and sectors are in the fallback table.

## Props

| Name          | Type                                             | Required | Default    | Description                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------- | ------------------------------------------------ | -------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`       | `number`                                         | Yes      | —          | Heading in degrees (read modulo 360).                                                                                                                                                                                                                                                                                                                                                         |
| `setpoint`    | `number`                                         | No       | —          | Target heading in degrees, drawn as a notch on the card.                                                                                                                                                                                                                                                                                                                                      |
| `recommended` | `{ from: number; to: number; color?: string }[]` | No       | —          | Recommended heading sectors in degrees; `to < from` wraps through north.                                                                                                                                                                                                                                                                                                                      |
| `orientation` | `'heading-up' \| 'north-up'`                     | No       | heading-up | `heading-up` turns the card under a fixed lubber line; `north-up` keeps north on top and turns a heading pointer.                                                                                                                                                                                                                                                                             |
| `majorStep`   | `number`                                         | No       | 30         | Degrees between labelled ticks.                                                                                                                                                                                                                                                                                                                                                               |
| `minorStep`   | `number`                                         | No       | 10         | Degrees between minor ticks.                                                                                                                                                                                                                                                                                                                                                                  |
| `labels`      | `Partial<CompassRoseLabels>`                     | No       | —          | Override the cardinal letters and table headings (for localisation).                                                                                                                                                                                                                                                                                                                          |
| `title`       | `string`                                         | Yes      | —          | Chart title (also aria-label).                                                                                                                                                                                                                                                                                                                                                                |
| `description` | `string`                                         | No       | —          | Supporting description text.                                                                                                                                                                                                                                                                                                                                                                  |
| `width`       | `number`                                         | No       | —          | Fixed SVG width in px. ⚠ **Omit for a responsive chart** — the chart fills and tracks its container via a ResizeObserver; there is no correct pixel number in a responsive grid. A fixed width is clamped to the container (max-inline-size: 100%) so it can never overflow its card, but it also stops the chart growing. `useChartSize` is NOT needed for this — charts call it internally. |
| `height`      | `number`                                         | No       | 240        | SVG height in px. Unlike `width`, height does NOT track the container — this is the knob you set to change the chart's aspect.                                                                                                                                                                                                                                                                |
| `className`   | `string`                                         | No       | —          | Additional CSS class names merged onto the root element.                                                                                                                                                                                                                                                                                                                                      |
| `plain`       | `boolean`                                        | No       | false      | Marks only — no tick labels or readout. For micro/inline charts.                                                                                                                                                                                                                                                                                                                              |

## Object types

### `InstrumentRange`

Shape of a `recommended` entry.

| Field   | Type     | Required | Description              |
| ------- | -------- | -------- | ------------------------ |
| `from`  | `number` | Yes      | Start heading (degrees). |
| `to`    | `number` | Yes      | End heading (degrees).   |
| `color` | `string` | No       | Sector fill.             |

### `CompassRoseLabels`

Text the compass renders.

| Field         | Type     | Required | Description |
| ------------- | -------- | -------- | ----------- |
| `north`       | `string` | Yes      | —           |
| `east`        | `string` | Yes      | —           |
| `south`       | `string` | Yes      | —           |
| `west`        | `string` | Yes      | —           |
| `heading`     | `string` | Yes      | —           |
| `setpoint`    | `string` | Yes      | —           |
| `deviation`   | `string` | Yes      | —           |
| `recommended` | `string` | Yes      | —           |

## Tokens

- `--cascivo-color-accent`
- `--cascivo-color-foreground`
- `--cascivo-color-foreground-muted`
- `--cascivo-color-success`
- `--cascivo-color-surface`
- `--cascivo-chart-grid`

## Examples

### Autopilot heading with setpoint

```jsx
import { CompassRose } from '@cascivo/charts'

;<CompassRose title="Heading" value={352} setpoint={10} recommended={[{ from: 340, to: 20 }]} />
```

## AI context prompt

Copy this into an LLM context bar before editing this component:

```text
I am modifying the cascivo CompassRose component (chart). A heading compass rose — a rotating card under a fixed lubber line (or a north-up card with a heading pointer), with degree ticks, an optional setpoint and recommended sectors.

Architecture constraints — follow exactly:
- Signals only (useSignal/useComputed/useSignalEffect from @cascivo/core). Never useState/useEffect/useContext/useReducer.
- Style only through --cascivo-* custom properties. No Tailwind, no inline styles, no CSS-in-JS.
- Responsive via @container queries on the canonical scale (30rem/40rem/64rem/80rem). Do not use global viewport @media breakpoints.
- @container queries need an ancestor that establishes containment (container-type: inline-size). An element can never be its own query container, so a component whose own rule restyles itself via @container must render an outer wrapper that establishes the container (see Grid/Columns). Section and other layout wrappers already establish one for their descendants.
- Visual states (hover/focus/active/disabled) via CSS pseudo-classes, not JS.
- CSS logical properties only (RTL-safe).

CompassRose is strictly bound to these tokens — use only these, do not invent token names:
  --cascivo-color-accent, --cascivo-color-foreground, --cascivo-color-foreground-muted, --cascivo-color-success, --cascivo-color-surface, --cascivo-chart-grid

Accessibility: role "img", WCAG 2.1-AA, keyboard: Tab (focus chart). Keep it AA.

Do not invent props, tokens, or global viewport media queries.
```
