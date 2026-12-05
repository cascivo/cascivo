import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Gauge',
  description:
    'A speedometer gauge — a value arc over a min–max sweep with threshold zones, ticks, and a needle.',
  category: 'chart',
  // Server HTML carries the SVG plus the accessible data <table> with the real values, so the
  // chart reads with JS off; JS adds hover, tooltips and transitions.
  clientJs: 'enhancement',
  states: [],
  variants: [],
  sizes: [],
  props: [
    {
      name: 'value',
      type: 'number',
      required: true,
      description: 'The value the needle points to.',
    },
    {
      name: 'min',
      description: 'Minimum allowed value.',
      type: 'number',
      required: false,
      default: '0',
    },
    {
      name: 'max',
      description: 'Maximum allowed value.',
      type: 'number',
      required: false,
      default: '100',
    },
    {
      name: 'thresholds',
      type: '{ upTo: number; color: string }[]',
      required: false,
      description: 'Coloured zones from min upward; the last should reach max.',
    },
    {
      name: 'setpoint',
      type: 'number',
      required: false,
      description: 'Target value, drawn as a marker across the band.',
    },
    {
      name: 'recommended',
      type: '{ from: number; to: number; color?: string }[]',
      required: false,
      description: 'Recommended ranges (value units), drawn as a thin arc just outside the band.',
    },
    {
      name: 'trend',
      type: "'up' | 'down' | 'steady'",
      required: false,
      description: 'Direction the value is moving in, drawn as an arrow under the readout.',
    },
    {
      name: 'unit',
      type: 'string',
      required: false,
      description: 'Suffix after the centre value.',
      default: "''",
    },
    {
      name: 'sweep',
      type: 'number',
      required: false,
      default: '270',
      description: 'Total sweep angle in degrees (270 = a speedometer arc).',
    },
    {
      name: 'ticks',
      type: 'number',
      required: false,
      default: '5',
      description: 'Major tick count.',
    },
    {
      name: 'title',
      type: 'string',
      required: true,
      description: 'Chart title (also aria-label).',
    },
    {
      name: 'description',
      description: 'Supporting description text.',
      type: 'string',
      required: false,
    },
    {
      name: 'width',
      description:
        'Fixed SVG width in px. ⚠ **Omit for a responsive chart** — the chart fills and tracks its container via a ResizeObserver; there is no correct pixel number in a responsive grid. A fixed width is clamped to the container (max-inline-size: 100%) so it can never overflow its card, but it also stops the chart growing. `useChartSize` is NOT needed for this — charts call it internally.',
      type: 'number',
      required: false,
    },
    {
      name: 'height',
      description:
        "SVG height in px. Unlike `width`, height does NOT track the container — this is the knob you set to change the chart's aspect.",
      type: 'number',
      required: false,
      default: '240',
    },
    {
      name: 'className',
      description: 'Additional CSS class names merged onto the root element.',
      type: 'string',
      required: false,
    },
    {
      name: 'plain',
      type: 'boolean',
      required: false,
      default: 'false',
      description: 'Marks only — no ticks/labels. For micro/inline charts.',
    },
  ],
  typeDefs: [
    {
      name: 'InstrumentRange',
      description: 'Shape of a `recommended` entry.',
      fields: [
        { name: 'from', type: 'number', required: true, description: 'Range start (value units).' },
        { name: 'to', type: 'number', required: true, description: 'Range end (value units).' },
        { name: 'color', type: 'string', required: false, description: 'Range fill.' },
      ],
    },
    {
      name: 'GaugeThreshold',
      description: 'Shape of the `thresholds` prop.',
      fields: [
        {
          name: 'upTo',
          type: 'number',
          required: true,
          description: 'Upper bound of this coloured zone (in value units).',
        },
        {
          name: 'color',
          type: 'string',
          required: true,
        },
      ],
    },
  ],
  tokens: [
    '--cascivo-color-accent',
    '--cascivo-color-foreground',
    '--cascivo-color-success',
    '--cascivo-chart-grid',
  ],
  accessibility: { role: 'img', wcag: '2.1-AA', keyboard: ['Tab (focus chart)'] },
  examples: [
    {
      title: 'Speedometer with zones',
      code: `import { Gauge } from '@cascivo/charts'

<Gauge
  title="CPU load"
  value={72}
  unit="%"
  thresholds={[
    { upTo: 50, color: 'var(--cascivo-chart-2)' },
    { upTo: 80, color: 'var(--cascivo-chart-3)' },
    { upTo: 100, color: 'var(--cascivo-chart-4)' },
  ]}
/>`,
    },
    {
      title: 'Engine RPM with setpoint and recommended range',
      code: `import { Gauge } from '@cascivo/charts'

<Gauge
  title="Engine"
  value={1480}
  min={0}
  max={2000}
  unit=" rpm"
  setpoint={1500}
  recommended={[{ from: 1200, to: 1700 }]}
  trend="up"
/>`,
    },
  ],
  dependencies: ['@cascivo/charts'],
  tags: ['chart', 'gauge', 'speedometer', 'kpi', 'data-viz'],
  intent: {
    whenToUse: [
      'A single value against a range with a needle and threshold zones',
      'Dashboard KPIs where a speedometer metaphor aids quick reading',
    ],
    whenNotToUse: [
      'Several progress values — use RadialBar',
      'A simple bar against thresholds — use Meter',
    ],
    antiPatterns: [],
    related: [
      {
        name: 'Meter',
        relationship: 'alternative',
        reason: 'Use a linear bar for a single value against thresholds',
      },
      {
        name: 'RadialBar',
        relationship: 'alternative',
        reason: 'Use concentric rings for multiple progress values',
      },
    ],
    a11yRationale: 'Renders with role="img"; the value and range are in the fallback table.',
    flexibility: [],
  },
}
