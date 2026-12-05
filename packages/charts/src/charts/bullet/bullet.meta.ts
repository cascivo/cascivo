import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Bullet',
  description: 'Bullet chart with background range bands, measure bar, and target tick.',
  category: 'chart',
  // Server HTML carries the SVG plus the accessible data <table> with the real values, so the
  // chart reads with JS off; JS adds hover, tooltips and transitions.
  clientJs: 'enhancement',
  states: [],
  variants: [],
  sizes: [],
  props: [
    { name: 'value', type: 'number', required: true, description: 'Current measure value' },
    { name: 'target', type: 'number', required: true, description: 'Target marker value' },
    {
      name: 'ranges',
      type: 'number[]',
      required: true,
      description: 'Qualitative range breakpoints (sorted ascending)',
    },
    {
      name: 'label',
      nameVisibility: 'visible',
      description: 'Text label for the control.',
      type: 'string',
      required: true,
    },
    {
      name: 'recommended',
      type: '{ from: number; to: number; color?: string }[]',
      required: false,
      description: 'Recommended ranges (value units), drawn as a thin strip along the bottom edge.',
    },
    {
      name: 'trend',
      type: "'up' | 'down' | 'steady'",
      required: false,
      description: 'Direction the value is moving in, shown as an arrow beside the label.',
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
      type: 'number',
      required: false,
      description: 'Domain maximum (defaults to last range)',
    },
    {
      name: 'width',
      description:
        'SVG width in px. **This chart is fixed-width by default** — it is a compact, inline chart meant to sit in a table cell or beside a label, so omitting `width` gives you 300px rather than a container-filling chart. Pass a number to change it. The catalogue-wide "omit for a responsive chart" note does not apply to this chart.',
      type: 'number',
      required: false,
      default: '300',
    },
    {
      name: 'height',
      description:
        "SVG height in px. Unlike `width`, height does NOT track the container — this is the knob you set to change the chart's aspect.",
      type: 'number',
      required: false,
      default: '40',
    },
    {
      name: 'className',
      description: 'Additional CSS class names merged onto the root element.',
      type: 'string',
      required: false,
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
  ],
  tokens: [
    '--cascivo-chart-1',
    '--cascivo-gray-200',
    '--cascivo-gray-300',
    '--cascivo-gray-400',
    '--cascivo-color-success',
  ],
  accessibility: { role: 'img', wcag: '2.1-AA', keyboard: [] },
  examples: [
    {
      title: 'Basic bullet chart',
      code: `import { Bullet } from '@cascivo/charts'

<Bullet value={72} target={80} ranges={[40, 70, 100]} label="Revenue %" />`,
    },
  ],
  dependencies: ['@cascivo/charts'],
  tags: ['chart', 'bullet', 'kpi', 'progress', 'data-viz'],
  intent: {
    whenToUse: [
      'Showing a single measure against a target with qualitative range bands',
      'Compact dashboard KPIs where space for a full gauge is limited',
    ],
    whenNotToUse: [
      'Displaying a metric without a target or comparative range — use Kpi',
      'Showing a simple completion or rated value — use Meter',
    ],
    antiPatterns: [],
    related: [
      {
        name: 'Meter',
        relationship: 'alternative',
        reason: 'Use for a rated value within a range without a target marker',
      },
      {
        name: 'Kpi',
        relationship: 'alternative',
        reason: 'Use for a single headline metric with a delta',
      },
    ],
    a11yRationale: 'Renders with role="img" and requires a label prop for screen reader labeling.',
    flexibility: [],
  },
}
