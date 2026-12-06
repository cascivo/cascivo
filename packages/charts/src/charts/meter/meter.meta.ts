import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Meter',
  description: 'Progress meter in bar or gauge variant with threshold coloring.',
  category: 'chart',
  clientJs: 'none',
  states: [],
  variants: ['bar', 'gauge'],
  sizes: [],
  props: [
    { name: 'value', type: 'number', required: true, description: 'Current value' },
    {
      name: 'label',
      nameVisibility: 'visible',
      description: 'Text label for the control.',
      type: 'string',
      required: true,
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
      name: 'variant',
      description: '`bar` draws a straight horizontal track; `gauge` draws a half-donut dial.',
      type: "'bar' | 'gauge'",
      required: false,
      default: 'bar',
    },
    {
      name: 'thresholds',
      type: 'MeterThresholds',
      required: false,
      description: 'Color breakpoints',
    },
    {
      name: 'setpoint',
      type: 'number',
      required: false,
      description: 'Target value, drawn as a marker on the track.',
    },
    {
      name: 'recommended',
      type: '{ from: number; to: number; color?: string }[]',
      required: false,
      description: 'Recommended ranges (value units), drawn as a thin strip on the track.',
    },
    {
      name: 'trend',
      type: "'up' | 'down' | 'steady'",
      required: false,
      description: 'Direction the value is moving in, shown as an arrow beside the label.',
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
      name: 'MeterThresholds',
      description: 'Shape of the `thresholds` prop.',
      fields: [
        {
          name: 'warning',
          type: 'number',
          required: false,
        },
        {
          name: 'critical',
          type: 'number',
          required: false,
        },
      ],
    },
  ],
  tokens: ['--cascivo-chart-1', '--cascivo-color-success', '--cascivo-color-foreground'],
  accessibility: { role: 'meter', wcag: '2.1-AA', keyboard: [] },
  examples: [
    {
      title: 'Basic meter',
      code: `import { Meter } from '@cascivo/charts'

<Meter value={72} label="CPU usage" />`,
    },
  ],
  dependencies: ['@cascivo/charts'],
  tags: ['chart', 'meter', 'gauge', 'progress', 'data-viz'],
  intent: {
    whenToUse: [
      'Showing a rated or gauged value within a known min/max range',
      'Surfacing threshold-based status (e.g. CPU, disk, score) as a bar or gauge',
    ],
    whenNotToUse: [
      'Showing task completion progress — use a ProgressBar',
      'Comparing a value against a target with range bands — use Bullet',
    ],
    antiPatterns: [],
    related: [
      {
        name: 'Bullet',
        relationship: 'alternative',
        reason: 'Use when a target marker and qualitative bands are needed',
      },
      {
        name: 'Kpi',
        relationship: 'alternative',
        reason: 'Use for a headline metric without a bounded range',
      },
    ],
    a11yRationale:
      'Renders with role="meter" exposing min, max, and current value to assistive tech.',
    flexibility: [],
  },
}
