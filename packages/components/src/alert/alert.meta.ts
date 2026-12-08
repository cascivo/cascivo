import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Alert',
  description: 'Highlights a short, important message inline',
  category: 'display',
  // The message renders in full; only the optional dismiss button needs JS.
  clientJs: 'enhancement',
  contractTier: 'static',
  anatomy: {
    root: {
      element: 'div',
      // `role` is `alert` or `status` depending on the variant, so it is not pinned here.
      data: { 'data-variant': ['default', 'info', 'success', 'warning', 'destructive'] },
      children: ['icon', 'body', 'dismiss'],
      // Dismissal state is a signal and the parts are conditional: not a static tree.
      emit: 'manual',
    },
    parts: {
      icon: { element: 'span', aria: ['aria-hidden'], children: ['$slot'], when: 'icon' },
      body: { element: 'div', children: ['title', 'content', 'action'] },
      title: { element: 'div', children: ['$text'], when: 'title' },
      content: { element: 'div', children: ['$slot'], when: 'children' },
      action: { element: 'button', children: ['$text'], when: 'action' },
      dismiss: {
        element: 'button',
        aria: ['aria-label'],
        children: ['$text'],
        when: 'dismissible',
      },
    },
  },
  states: [],
  variants: ['default', 'info', 'success', 'warning', 'destructive'],
  sizes: [],
  props: [
    {
      name: 'variant',
      description:
        'Severity tone. Accepts the catalog-wide `Tone` vocabulary (`neutral | info | success | warning | danger`) plus the historical spellings `default` (→ neutral) and `destructive`/`error` (→ danger). Sets the icon and the accent colour; `warning` and `danger` use role="alert".',
      type: "'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'destructive' | 'error' | 'default'",
      required: false,
      default: 'default',
    },
    {
      name: 'title',
      description: 'Title text for the component.',
      type: 'string',
      required: false,
    },
    {
      name: 'icon',
      description: 'Icon element rendered in the component.',
      type: 'ReactNode',
      required: false,
    },
    {
      name: 'dismissible',
      description: 'When true, shows a control to dismiss the component.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'onDismiss',
      description: 'Called when the component is dismissed.',
      type: '() => void',
      required: false,
    },
    {
      name: 'action',
      description: 'Primary action shown in the component.',
      type: '{ label: string; onClick: () => void }',
      required: false,
    },
    {
      name: 'children',
      type: 'ReactNode',
      required: false,
      description: 'Alert body content',
    },
  ],
  tokens: [
    '--cascivo-color-info',
    '--cascivo-color-success',
    '--cascivo-color-warning',
    '--cascivo-color-destructive',
    '--cascivo-color-border',
    '--cascivo-radius-md',
  ],
  accessibility: {
    role: 'alert',
    wcag: '2.2-AA',
    keyboard: [],
    reducedMotion: true,
    forcedColors: true,
  },
  examples: [
    { title: 'Info', code: '<Alert variant="info" title="Heads up">Your trial ends soon.</Alert>' },
    {
      title: 'Dismissible',
      code: '<Alert variant="success" dismissible title="Saved">Changes saved.</Alert>',
    },
    {
      title: 'Actionable',
      code: '<Alert variant="warning" title="Update available" action={{ label: \'Update now\', onClick: update }}>A new version is ready.</Alert>',
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  tags: ['notification', 'message', 'feedback'],
  intent: {
    whenToUse: [
      'Surfacing a persistent, contextual message inline within a view (warning, error, info, success)',
      'Communicating status that should stay visible until read or resolved',
      'Offering an inline recovery action tied to the message (action prop)',
    ],
    whenNotToUse: [
      'Transient confirmation that should auto-dismiss — use Toast',
      'Blocking the user for a decision — use Modal or AlertDialog',
    ],
    antiPatterns: [
      {
        bad: 'Auto-dismissing an Alert on a timer to mimic a notification',
        good: '<Toast> for ephemeral feedback',
        why: 'Alerts persist by design; auto-hiding important inline context risks the user missing it',
      },
    ],
    related: [
      {
        name: 'Toast',
        relationship: 'alternative',
        reason: 'Toast auto-dismisses and floats; Alert persists inline in the layout',
      },
      {
        name: 'AlertDialog',
        relationship: 'alternative',
        reason: 'Use AlertDialog when the message must block and demand a choice',
      },
    ],
    a11yRationale:
      'role="alert" makes assistive tech announce the message when it appears; the dismiss control is a real button so it is reachable and labeled, and color is paired with an icon/title so meaning is not conveyed by hue alone',
    content: {
      tone: 'Direct and specific — state what happened and what to do next',
      notes: 'Title is a short summary; body explains. Avoid alarmist all-caps.',
    },
    flexibility: [
      {
        area: 'variant',
        level: 'flexible',
        note: 'Choose the severity variant that matches the message; default is neutral',
      },
      {
        area: 'token names',
        level: 'strict',
        note: 'Severity colors must resolve to --cascivo-color-info/success/warning/destructive',
      },
    ],
  },
}
