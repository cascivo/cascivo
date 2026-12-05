import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'AlertList',
  description:
    'Priority-sorted list of operational alerts with severity, acknowledge action and severity-aware screen-reader announcements',
  category: 'display',
  clientJs: 'required',
  contractTier: 'static',
  anatomy: {
    root: {
      element: 'section',
      local: 'alertList',
      aria: ['aria-label'],
      children: ['list', 'empty'],
      // Rows are generated from `items` at render time, so the markup is not a static tree.
      emit: 'manual',
    },
    parts: {
      list: { element: 'ul', children: ['item'], when: 'items' },
      empty: { element: 'p', children: ['$text'], when: 'items.length === 0' },
      item: {
        element: 'li',
        data: {
          'data-severity': ['critical', 'high', 'medium', 'low', 'diagnostic'],
          'data-unacked': 'boolean',
          'data-flash': ['fast', 'slow'],
        },
        children: ['select', 'ack'],
      },
      select: { element: 'button', children: ['marker', 'text'] },
      marker: { element: 'span', aria: ['aria-hidden'] },
      text: { element: 'span', children: ['meta', 'title', 'description'] },
      meta: { element: 'span', children: ['severity', 'state'] },
      severity: { element: 'span', children: ['$text'] },
      state: { element: 'span', children: ['$text'], when: 'unacknowledged' },
      title: { element: 'span', children: ['$text'] },
      description: { element: 'span', children: ['$slot'], when: 'description' },
      ack: { element: 'button', aria: ['aria-label'], children: ['$text'], when: 'onAcknowledge' },
    },
  },
  states: [],
  variants: [],
  sizes: [],
  props: [
    {
      name: 'items',
      description:
        'Alerts to show: `{ id, severity, raisedAt, title, description?, acknowledged? }`. Sorted by severity, then unacknowledged first, then newest first. Severity is `critical | high | medium | low | diagnostic`; only critical and high need acknowledgement.',
      type: 'readonly AlertListItem[]',
      required: true,
    },
    {
      name: 'onSelect',
      description: 'Called with the alert id when its row is activated.',
      type: '(id: string) => void',
      required: false,
    },
    {
      name: 'onAcknowledge',
      description:
        'Called with the alert id when Acknowledge is pressed. Omit to hide the button; unacknowledged rows still carry the non-colour cue.',
      type: '(id: string) => void',
      required: false,
    },
    {
      name: 'unackedOnly',
      description: 'Show only alerts that still need acknowledgement.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'labels',
      description: 'Override the built-in strings (list label, empty text, acknowledge).',
      type: 'AlertListLabels',
      required: false,
    },
  ],
  typeDefs: [
    {
      name: 'AlertListItem',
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
        { name: 'title', type: 'string', required: true, description: 'Short alert text.' },
        {
          name: 'description',
          type: 'ReactNode',
          required: false,
          description: 'Optional detail line.',
        },
      ],
    },
  ],
  tokens: [
    '--cascivo-font-sans',
    '--cascivo-font-medium',
    '--cascivo-text-xs',
    '--cascivo-text-sm',
    '--cascivo-space-1',
    '--cascivo-space-2',
    '--cascivo-space-3',
    '--cascivo-space-4',
    '--cascivo-radius-surface',
    '--cascivo-radius-full',
    '--cascivo-color-text',
    '--cascivo-color-text-muted',
    '--cascivo-color-surface',
    '--cascivo-color-border',
    '--cascivo-color-bg-subtle',
    '--cascivo-alert-critical',
    '--cascivo-alert-high',
    '--cascivo-alert-medium',
    '--cascivo-alert-low',
    '--cascivo-alert-diagnostic',
    '--cascivo-flash-phase',
    '--cascivo-flash-phase-fast',
    '--cascivo-target-min-coarse',
  ],
  accessibility: {
    role: 'region',
    wcag: '2.2-AA',
    keyboard: ['Tab', 'Enter', 'Space'],
    reducedMotion: true,
    forcedColors: true,
  },
  examples: [
    {
      title: 'Acknowledge',
      code: `<AlertList items={[{ id: 'a1', severity: 'critical', raisedAt: 2, title: 'Engine fire' }, { id: 'a2', severity: 'low', raisedAt: 1, title: 'Door open' }]} onSelect={() => {}} onAcknowledge={() => {}} />`,
    },
    {
      title: 'Unacknowledged only',
      code: `<AlertList unackedOnly items={[{ id: 'a1', severity: 'critical', raisedAt: 2, title: 'Engine fire' }, { id: 'a2', severity: 'low', raisedAt: 1, title: 'Door open' }]} onAcknowledge={() => {}} />`,
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  tags: ['alarm', 'alert', 'severity', 'acknowledge', 'operations', 'maritime', 'monitoring'],
  intent: {
    whenToUse: [
      'Operator consoles and monitoring dashboards with many concurrent alerts of differing priority',
      'Alerts that must be acknowledged (critical, high) before they are considered handled',
    ],
    whenNotToUse: ['A single inline message — use Alert', 'Transient confirmations — use Toast'],
    antiPatterns: [
      {
        bad: 'Colouring rows by severity and nothing else',
        good: 'Rely on the built-in severity label and the unacknowledged marker',
        why: 'Colour alone fails colour-blind operators and forced-colors mode',
      },
    ],
    related: [
      {
        name: 'AlertCounter',
        relationship: 'pairs-with',
        reason: 'Compact severity tally for the header',
      },
      { name: 'Alert', relationship: 'alternative', reason: 'Single inline message' },
    ],
    a11yRationale:
      'New alerts are announced through one persistent live region: assertive for unacknowledged critical, polite otherwise. Severity is text, unacknowledged state is text plus a heavier edge, and the flash is a synced, sub-3 Hz, reduced-motion-gated accent on the dot only.',
    flexibility: [
      {
        area: 'token names',
        level: 'strict',
        note: 'Severity colours must come from --cascivo-alert-* so every theme stays legible',
      },
    ],
  },
}
