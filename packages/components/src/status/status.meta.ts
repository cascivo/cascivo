import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Status',
  description: 'Colored dot with a label communicating the state of a system or entity',
  category: 'display',
  clientJs: 'none',
  contractTier: 'static',
  anatomy: {
    root: {
      element: 'span',
      data: {
        'data-status': ['success', 'warning', 'error', 'info', 'neutral', 'new'],
        'data-pulse': 'boolean',
      },
      children: ['dot', '$slot'],
      // `data-status` goes through a tone lookup at render time.
      emit: 'manual',
    },
    parts: {
      dot: { element: 'span', aria: ['aria-hidden'] },
    },
  },
  states: [],
  variants: ['success', 'warning', 'error', 'info', 'neutral', 'new'],
  sizes: [],
  props: [
    {
      name: 'status',
      description:
        'Status state. `new` is the unread dot: it paints with the theme spark (lime in graphite) instead of a severity colour.',
      type: "'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'destructive' | 'error' | 'default' | 'new'",
      required: false,
      default: 'neutral',
    },
    {
      name: 'pulse',
      type: 'boolean',
      required: false,
      default: 'false',
      description: 'Pulses the dot — gated behind prefers-reduced-motion: no-preference',
    },
    {
      name: 'children',
      type: 'ReactNode',
      required: false,
      description: 'Status label',
    },
  ],
  tokens: [
    '--cascivo-color-success',
    '--cascivo-color-warning',
    '--cascivo-color-error',
    '--cascivo-color-info',
    '--cascivo-color-text-muted',
    '--cascivo-color-text',
    '--cascivo-radius-full',
  ],
  accessibility: {
    role: 'none',
    wcag: '2.2-AA',
    keyboard: [],
  },
  examples: [
    { title: 'Default', code: '<Status>Unknown</Status>' },
    { title: 'Success', code: '<Status status="success">Operational</Status>' },
    {
      title: 'Pulsing',
      code: '<Status status="info" pulse>Deploying</Status>',
      description: 'The pulse animation respects prefers-reduced-motion',
    },
    {
      title: 'Unread',
      code: '<Status status="new">3 new</Status>',
      description: 'The spark dot for "new"; lime with an edge ring in the graphite theme',
    },
  ],
  dependencies: ['@cascivo/core'],
  tags: ['status', 'indicator', 'dot', 'badge'],
  intent: {
    whenToUse: [
      'Communicating the live state of a system or entity (operational, deploying, down)',
      'Pairing a colored dot with a text label for an at-a-glance state',
      'Drawing attention to an active/changing state with an optional pulse',
    ],
    whenNotToUse: [
      'A static category or count label — use Badge',
      'An identity thumbnail with presence — use Avatar with its status prop',
    ],
    antiPatterns: [
      {
        bad: '<Status status="success" /> with no label',
        good: '<Status status="success">Operational</Status>',
        why: 'A bare colored dot conveys nothing to color-blind or screen-reader users; always pair with text',
      },
    ],
    related: [
      {
        name: 'Badge',
        relationship: 'alternative',
        reason: 'Badge labels categories; Status reflects live state with a dot',
      },
      {
        name: 'Avatar',
        relationship: 'alternative',
        reason: 'Avatar embeds presence status on an identity',
      },
    ],
    a11yRationale:
      'Meaning is carried by the text label, never by the dot color alone; the pulse animation is gated behind prefers-reduced-motion: no-preference so it never animates for users who opt out',
    content: {
      tone: 'Short state words (Operational, Degraded, Down)',
      notes: 'Label the state, not the color',
    },
    flexibility: [
      {
        area: 'pulse',
        level: 'flexible',
        note: 'Enable pulse only for actively-changing states',
      },
      {
        area: 'token names',
        level: 'strict',
        note: 'State colors must resolve to --cascivo-color-success/warning/error/info',
      },
    ],
  },
}
