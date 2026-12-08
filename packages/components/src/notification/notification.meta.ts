import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Notification',
  description:
    'Inline, actionable notification banner that surfaces a titled message with an optional recovery action',
  category: 'feedback',
  // The title and message render in full; JS only drives the optional action and dismissal.
  clientJs: 'enhancement',
  contractTier: 'static',
  anatomy: {
    root: {
      element: 'div',
      // `role` is `alert` (warning, error) or `status` (the rest), so it is not pinned here.
      data: { 'data-variant': ['info', 'success', 'warning', 'error'] },
      children: ['icon', 'body', 'dismiss'],
      // Dismissal is a signal wrapped in Presence: not a static tree.
      emit: 'manual',
    },
    parts: {
      icon: { element: 'span', aria: ['aria-hidden'], children: ['$slot'] },
      body: { element: 'div', children: ['title', 'description', 'actions'] },
      title: { element: 'div', children: ['$slot'] },
      description: { element: 'div', children: ['$slot'], when: 'description' },
      actions: { element: 'div', children: ['$slot'], when: 'actions' },
      dismiss: {
        element: 'button',
        aria: ['aria-label'],
        children: ['$text'],
        when: 'dismissible || onDismiss',
      },
    },
  },
  states: [],
  variants: ['info', 'success', 'warning', 'error'],
  sizes: [],
  props: [
    {
      name: 'title',
      description: 'Title text for the component.',
      type: 'ReactNode',
      required: true,
    },
    {
      name: 'description',
      description: 'Supporting description text.',
      type: 'ReactNode',
      required: false,
    },
    {
      name: 'variant',
      description:
        "Severity tone. Accepts the catalog-wide `Tone` vocabulary (`neutral | info | success | warning | danger`) plus Notification's historical spellings (`error`, `destructive` → danger).",
      type: "'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'destructive' | 'error' | 'default'",
      required: false,
      default: 'info',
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
      name: 'actions',
      description: 'Action elements shown in the notification.',
      type: 'ReactNode',
      required: false,
    },
    {
      name: 'icon',
      description: 'Icon element rendered in the component.',
      type: 'ReactNode',
      required: false,
    },
    {
      name: 'labels',
      description: 'Overrides for the component’s user-visible strings (i18n).',
      type: '{ dismiss?: string }',
      required: false,
    },
  ],
  tokens: [
    '--cascivo-color-info',
    '--cascivo-color-success',
    '--cascivo-color-warning',
    '--cascivo-color-destructive',
    '--cascivo-color-border',
    '--cascivo-color-surface',
    '--cascivo-radius-surface',
    '--cascivo-motion-enter',
    '--cascivo-motion-exit',
  ],
  accessibility: {
    role: 'alert',
    wcag: '2.2-AA',
    keyboard: [],
    reducedMotion: true,
    forcedColors: true,
  },
  examples: [
    {
      title: 'Info',
      code: '<Notification variant="info" title="Sync complete" description="Your files are up to date." />',
    },
    {
      title: 'Dismissible',
      code: '<Notification variant="success" title="Saved" dismissible onDismiss={handleDismiss} />',
    },
    {
      title: 'Actionable',
      code: '<Notification variant="error" title="Upload failed" description="The connection dropped." actions={<Button onClick={retry}>Retry</Button>} />',
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  tags: ['notification', 'banner', 'message', 'feedback', 'actionable'],
  intent: {
    whenToUse: [
      'Surfacing a prominent, often actionable message in the page flow (sync result, failed upload, available update)',
      'Pairing a status message with one or more recovery actions via the actions slot',
      'Communicating outcomes that should persist until the user reads or acts on them',
    ],
    whenNotToUse: [
      'Transient, auto-dismissing feedback that floats above the layout — use Toast',
      'A terse single-line action status next to a control — use InlineLoading',
      'Blocking the user for a required decision — use Modal or AlertDialog',
    ],
    antiPatterns: [
      {
        bad: 'Stacking Notifications in a fixed corner viewport on a timer to fake toasts',
        good: '<Toast> for ephemeral, floating, auto-dismissing feedback',
        why: 'Notification is an in-flow banner; faking toast behavior duplicates Toast and breaks layout expectations',
      },
    ],
    related: [
      {
        name: 'Toast',
        relationship: 'alternative',
        reason: 'Toast floats and auto-dismisses; Notification stays inline in the document flow',
      },
      {
        name: 'Alert',
        relationship: 'alternative',
        reason:
          'Alert is a lighter inline message; Notification leans into a leading variant icon and an actions slot',
      },
    ],
    a11yRationale:
      'role="alert" for warning and error so assistive tech announces them assertively, role="status" for info and success; the variant icon is decorative (aria-hidden) and color is always paired with the icon and title, and the dismiss control is a labeled button',
    content: {
      tone: 'Clear and outcome-focused — state what happened and the next step',
      notes:
        'Title summarizes; description adds detail. Put recovery controls in the actions slot, not the title.',
    },
    flexibility: [
      {
        area: 'icon',
        level: 'flexible',
        note: 'A variant-appropriate icon is supplied by default; override with the icon prop',
      },
      {
        area: 'actions',
        level: 'flexible',
        note: 'Any ReactNode (typically Buttons) can fill the actions slot',
      },
      {
        area: 'role mapping',
        level: 'strict',
        note: 'warning/error must use role="alert"; info/success use role="status"',
      },
    ],
  },
}
