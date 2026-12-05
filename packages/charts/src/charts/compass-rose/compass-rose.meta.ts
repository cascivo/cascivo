import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'CompassRose',
  description:
    'A heading compass rose — a rotating card under a fixed lubber line (or a north-up card with a heading pointer), with degree ticks, an optional setpoint and recommended sectors.',
  category: 'chart',
  // Server HTML carries the SVG plus the accessible data <table> with the real values, so the
  // chart reads with JS off; JS adds the shortest-path rotation transition.
  clientJs: 'enhancement',
  states: [],
  variants: [],
  sizes: [],
  props: [
    {
      name: 'value',
      type: 'number',
      required: true,
      description: 'Heading in degrees (read modulo 360).',
    },
    {
      name: 'setpoint',
      type: 'number',
      required: false,
      description: 'Target heading in degrees, drawn as a notch on the card.',
    },
    {
      name: 'recommended',
      type: '{ from: number; to: number; color?: string }[]',
      required: false,
      description: 'Recommended heading sectors in degrees; `to < from` wraps through north.',
    },
    {
      name: 'orientation',
      type: "'heading-up' | 'north-up'",
      required: false,
      default: 'heading-up',
      description:
        '`heading-up` turns the card under a fixed lubber line; `north-up` keeps north on top and turns a heading pointer.',
    },
    {
      name: 'majorStep',
      type: 'number',
      required: false,
      default: '30',
      description: 'Degrees between labelled ticks.',
    },
    {
      name: 'minorStep',
      type: 'number',
      required: false,
      default: '10',
      description: 'Degrees between minor ticks.',
    },
    {
      name: 'labels',
      type: 'Partial<CompassRoseLabels>',
      required: false,
      description: 'Override the cardinal letters and table headings (for localisation).',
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
      description: 'Marks only — no tick labels or readout. For micro/inline charts.',
    },
  ],
  typeDefs: [
    {
      name: 'InstrumentRange',
      description: 'Shape of a `recommended` entry.',
      fields: [
        { name: 'from', type: 'number', required: true, description: 'Start heading (degrees).' },
        { name: 'to', type: 'number', required: true, description: 'End heading (degrees).' },
        { name: 'color', type: 'string', required: false, description: 'Sector fill.' },
      ],
    },
    {
      name: 'CompassRoseLabels',
      description: 'Text the compass renders.',
      fields: [
        { name: 'north', type: 'string', required: true },
        { name: 'east', type: 'string', required: true },
        { name: 'south', type: 'string', required: true },
        { name: 'west', type: 'string', required: true },
        { name: 'heading', type: 'string', required: true },
        { name: 'setpoint', type: 'string', required: true },
        { name: 'deviation', type: 'string', required: true },
        { name: 'recommended', type: 'string', required: true },
      ],
    },
  ],
  tokens: [
    '--cascivo-color-accent',
    '--cascivo-color-foreground',
    '--cascivo-color-foreground-muted',
    '--cascivo-color-success',
    '--cascivo-color-surface',
    '--cascivo-chart-grid',
  ],
  accessibility: { role: 'img', wcag: '2.1-AA', keyboard: ['Tab (focus chart)'] },
  examples: [
    {
      title: 'Autopilot heading with setpoint',
      code: `import { CompassRose } from '@cascivo/charts'

<CompassRose
  title="Heading"
  value={352}
  setpoint={10}
  recommended={[{ from: 340, to: 20 }]}
/>`,
    },
  ],
  dependencies: ['@cascivo/charts'],
  tags: ['chart', 'compass', 'heading', 'instrument', 'maritime', 'data-viz'],
  intent: {
    whenToUse: [
      'A heading or bearing that wraps at 360°',
      'Showing a heading against a target heading or a recommended sector',
    ],
    whenNotToUse: [
      'A linear value against a range — use Gauge',
      'Several directional magnitudes — use Polar',
    ],
    antiPatterns: [],
    related: [
      {
        name: 'Gauge',
        relationship: 'alternative',
        reason: 'Use a gauge for a bounded linear value',
      },
    ],
    a11yRationale:
      'Renders with role="img"; heading, setpoint, deviation and sectors are in the fallback table.',
    flexibility: [],
  },
}
