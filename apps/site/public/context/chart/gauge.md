# Gauge

**Category:** chart  
**Description:** A speedometer gauge — a value arc over a min–max sweep with threshold zones, ticks, and a needle.

## When to use

- A single value against a range with a needle and threshold zones
- Dashboard KPIs where a speedometer metaphor aids quick reading

## When NOT to use

- Several progress values — use RadialBar
- A simple bar against thresholds — use Meter

## Related components

- **Meter** (alternative): Use a linear bar for a single value against thresholds
- **RadialBar** (alternative): Use concentric rings for multiple progress values

## Accessibility rationale

Renders with role="img"; the value and range are in the fallback table.

## Props

| Name          | Type                                             | Required | Default | Description                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------- | ------------------------------------------------ | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`       | `number`                                         | Yes      | —       | The value the needle points to.                                                                                                                                                                                                                                                                                                                                                               |
| `min`         | `number`                                         | No       | 0       | Minimum allowed value.                                                                                                                                                                                                                                                                                                                                                                        |
| `max`         | `number`                                         | No       | 100     | Maximum allowed value.                                                                                                                                                                                                                                                                                                                                                                        |
| `thresholds`  | `{ upTo: number; color: string }[]`              | No       | —       | Coloured zones from min upward; the last should reach max.                                                                                                                                                                                                                                                                                                                                    |
| `setpoint`    | `number`                                         | No       | —       | Target value, drawn as a marker across the band.                                                                                                                                                                                                                                                                                                                                              |
| `recommended` | `{ from: number; to: number; color?: string }[]` | No       | —       | Recommended ranges (value units), drawn as a thin arc just outside the band.                                                                                                                                                                                                                                                                                                                  |
| `trend`       | `'up' \| 'down' \| 'steady'`                     | No       | —       | Direction the value is moving in, drawn as an arrow under the readout.                                                                                                                                                                                                                                                                                                                        |
| `unit`        | `string`                                         | No       | ''      | Suffix after the centre value.                                                                                                                                                                                                                                                                                                                                                                |
| `sweep`       | `number`                                         | No       | 270     | Total sweep angle in degrees (270 = a speedometer arc).                                                                                                                                                                                                                                                                                                                                       |
| `ticks`       | `number`                                         | No       | 5       | Major tick count.                                                                                                                                                                                                                                                                                                                                                                             |
| `title`       | `string`                                         | Yes      | —       | Chart title (also aria-label).                                                                                                                                                                                                                                                                                                                                                                |
| `description` | `string`                                         | No       | —       | Supporting description text.                                                                                                                                                                                                                                                                                                                                                                  |
| `width`       | `number`                                         | No       | —       | Fixed SVG width in px. ⚠ **Omit for a responsive chart** — the chart fills and tracks its container via a ResizeObserver; there is no correct pixel number in a responsive grid. A fixed width is clamped to the container (max-inline-size: 100%) so it can never overflow its card, but it also stops the chart growing. `useChartSize` is NOT needed for this — charts call it internally. |
| `height`      | `number`                                         | No       | 240     | SVG height in px. Unlike `width`, height does NOT track the container — this is the knob you set to change the chart's aspect.                                                                                                                                                                                                                                                                |
| `className`   | `string`                                         | No       | —       | Additional CSS class names merged onto the root element.                                                                                                                                                                                                                                                                                                                                      |
| `plain`       | `boolean`                                        | No       | false   | Marks only — no ticks/labels. For micro/inline charts.                                                                                                                                                                                                                                                                                                                                        |

## Object types

### `InstrumentRange`

Shape of a `recommended` entry.

| Field   | Type     | Required | Description                |
| ------- | -------- | -------- | -------------------------- |
| `from`  | `number` | Yes      | Range start (value units). |
| `to`    | `number` | Yes      | Range end (value units).   |
| `color` | `string` | No       | Range fill.                |

### `GaugeThreshold`

Shape of the `thresholds` prop.

| Field   | Type     | Required | Description                                         |
| ------- | -------- | -------- | --------------------------------------------------- |
| `upTo`  | `number` | Yes      | Upper bound of this coloured zone (in value units). |
| `color` | `string` | Yes      | —                                                   |

## Tokens

- `--cascivo-color-accent`
- `--cascivo-color-foreground`
- `--cascivo-color-success`
- `--cascivo-chart-grid`

## Examples

### Speedometer with zones

```jsx
import { Gauge } from '@cascivo/charts'

;<Gauge
  title="CPU load"
  value={72}
  unit="%"
  thresholds={[
    { upTo: 50, color: 'var(--cascivo-chart-2)' },
    { upTo: 80, color: 'var(--cascivo-chart-3)' },
    { upTo: 100, color: 'var(--cascivo-chart-4)' },
  ]}
/>
```

### Engine RPM with setpoint and recommended range

```jsx
import { Gauge } from '@cascivo/charts'

;<Gauge
  title="Engine"
  value={1480}
  min={0}
  max={2000}
  unit=" rpm"
  setpoint={1500}
  recommended={[{ from: 1200, to: 1700 }]}
  trend="up"
/>
```

## AI context prompt

Copy this into an LLM context bar before editing this component:

```text
I am modifying the cascivo Gauge component (chart). A speedometer gauge — a value arc over a min–max sweep with threshold zones, ticks, and a needle.

Architecture constraints — follow exactly:
- Signals only (useSignal/useComputed/useSignalEffect from @cascivo/core). Never useState/useEffect/useContext/useReducer.
- Style only through --cascivo-* custom properties. No Tailwind, no inline styles, no CSS-in-JS.
- Responsive via @container queries on the canonical scale (30rem/40rem/64rem/80rem). Do not use global viewport @media breakpoints.
- @container queries need an ancestor that establishes containment (container-type: inline-size). An element can never be its own query container, so a component whose own rule restyles itself via @container must render an outer wrapper that establishes the container (see Grid/Columns). Section and other layout wrappers already establish one for their descendants.
- Visual states (hover/focus/active/disabled) via CSS pseudo-classes, not JS.
- CSS logical properties only (RTL-safe).

Gauge is strictly bound to these tokens — use only these, do not invent token names:
  --cascivo-color-accent, --cascivo-color-foreground, --cascivo-color-success, --cascivo-chart-grid

Accessibility: role "img", WCAG 2.1-AA, keyboard: Tab (focus chart). Keep it AA.

Do not invent props, tokens, or global viewport media queries.
```
