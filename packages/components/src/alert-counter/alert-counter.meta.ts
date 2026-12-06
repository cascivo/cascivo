import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'AlertCounter',
  description: 'Compact per-severity alert tally with one accessible summary label',
  category: 'display',
  clientJs: 'none',
  contractTier: 'static',
  anatomy: {
    root: {
      element: 'span',
      local: 'alertCounter',
      aria: ['aria-label'],
      children: ['tier'],
      // Tiers are generated from `items` at render time.
      emit: 'manual',
    },
    parts: {
      tier: {
        element: 'span',
        data: {
          'data-severity': ['critical', 'high', 'medium', 'low', 'diagnostic'],
          'data-unacked': 'boolean',
          'data-flash': ['fast', 'slow'],
        },
        children: ['dot', '$text'],
      },
      dot: { element: 'span', aria: ['aria-hidden'] },
    },
  },
  states: [],
  variants: [],
  sizes: [],
  props: [
    {
      name: 'items',
      description:
        'Alerts to count: `{ id, severity, raisedAt, acknowledged? }`. Each non-empty severity shows its count; unacknowledged critical/high dots flash on the shared clock.',
      type: 'readonly AlertRecord[]',
      required: true,
    },
  ],
  typeDefs: [
    {
      name: 'AlertRecord',
      fields: [
        { name: 'id', type: 'string', required: true, description: 'Stable alert id.' },
        {
          name: 'severity',
          type: "'critical' | 'high' | 'medium' | 'low' | 'diagnostic'",
          required: true,
          description: 'Priority tier; only critical and high need acknowledgement.',
        },
        {
          name: 'raisedAt',
          type: 'number',
          required: true,
          description: 'Epoch ms the alert was raised; newer sorts first within a tier.',
        },
        {
          name: 'acknowledged',
          type: 'boolean',
          required: false,
          description: 'True once an operator acknowledged it.',
        },
      ],
    },
  ],
  tokens: [
    '--cascivo-font-sans',
    '--cascivo-text-sm',
    '--cascivo-space-1',
    '--cascivo-space-3',
    '--cascivo-radius-full',
    '--cascivo-color-text',
    '--cascivo-alert-critical',
    '--cascivo-alert-high',
    '--cascivo-alert-medium',
    '--cascivo-alert-low',
    '--cascivo-alert-diagnostic',
    '--cascivo-flash-phase',
    '--cascivo-flash-phase-fast',
  ],
  accessibility: {
    role: 'img',
    wcag: '2.2-AA',
    keyboard: [],
    reducedMotion: true,
    forcedColors: true,
  },
  examples: [
    {
      title: 'Header tally',
      code: `<AlertCounter items={[{ id: 'a1', severity: 'critical', raisedAt: 2 }, { id: 'a2', severity: 'low', raisedAt: 1 }]} />`,
    },
  ],
  dependencies: ['@cascivo/core'],
  registryDependencies: ['alert-list'],
  tags: ['alarm', 'alert', 'severity', 'count', 'operations', 'maritime', 'monitoring'],
  intent: {
    whenToUse: ['A glanceable severity tally in a header, status bar or nav item'],
    whenNotToUse: ['Listing the alerts themselves — use AlertList'],
    antiPatterns: [
      {
        bad: 'A bare red number badge',
        good: '<AlertCounter items={alerts} />',
        why: 'Counts per severity with a text summary label; colour is never the only cue',
      },
    ],
    related: [
      {
        name: 'AlertList',
        relationship: 'pairs-with',
        reason: 'The detailed list behind the tally',
      },
    ],
    a11yRationale:
      'One aria-label summarises totals, unacknowledged count and per-severity counts; the visible dots are decorative. Unacknowledged tiers carry a ring in addition to the flash, which reduced-motion users never see.',
    flexibility: [
      {
        area: 'token names',
        level: 'strict',
        note: 'Severity colours must come from --cascivo-alert-*',
      },
    ],
  },
}
