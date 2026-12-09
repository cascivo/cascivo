import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Toast',
  // Imperative module: no single `Toast` export — mount the provider, call useToast().
  importSymbols: 'ToastProvider, useToast',
  description: 'Transient notification surfaced via the useToast hook',
  category: 'overlay',
  // A toast only exists because useToast() created it at runtime; the server renders nothing.
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    // The provider's viewport holds the toasts; a toast only exists once useToast() queued it.
    root: {
      element: 'div',
      local: 'viewport',
      role: 'region',
      aria: ['aria-label'],
      children: ['toast'],
    },
    parts: {
      toast: {
        element: 'div',
        // `alert`/`status` follow the assertive variants.
        role: 'status',
        data: {
          'data-variant': ['default', 'info', 'success', 'warning', 'destructive'],
          'data-state': ['visible', 'dismissing', 'gone'],
        },
        aria: ['aria-live'],
        children: ['icon', 'body', 'close'],
      },
      // A decorative glyph for every tone but `default`.
      icon: {
        element: 'span',
        aria: ['aria-hidden'],
        children: ['$text'],
        when: "variant !== 'default'",
      },
      body: { element: 'div', children: ['title', 'description'] },
      title: { element: 'div', children: ['$text'] },
      description: { element: 'div', children: ['$text'], when: 'description' },
      close: { element: 'button', aria: ['aria-label'], children: ['$text'] },
    },
  },
  states: ['visible', 'dismissing', 'gone'],
  variants: ['default', 'info', 'success', 'warning', 'destructive'],
  sizes: [],
  props: [
    { name: 'title', description: 'Title text for the component.', type: 'string', required: true },
    {
      name: 'description',
      description: 'Supporting description text.',
      type: 'string',
      required: false,
    },
    {
      name: 'variant',
      description:
        'Severity tone. Accepts the catalog-wide `Tone` vocabulary (`neutral | info | success | warning | danger`) plus the historical spellings `default` (→ neutral) and `destructive`/`error` (→ danger). Sets the icon and the accent colour; `danger` escalates to role="alert".',
      type: "'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'destructive' | 'error' | 'default'",
      required: false,
      default: 'default',
    },
    {
      name: 'duration',
      description: 'How long (ms) the toast stays visible before auto-dismiss.',
      type: 'number',
      required: false,
      default: '5000',
    },
  ],
  tokens: [
    '--cascivo-color-surface-overlay',
    '--cascivo-color-info',
    '--cascivo-color-success',
    '--cascivo-color-warning',
    '--cascivo-color-destructive',
    '--cascivo-radius-md',
    '--cascivo-z-toast',
  ],
  accessibility: {
    role: 'status',
    wcag: '2.2-AA',
    keyboard: ['Tab'],
    reducedMotion: true,
    forcedColors: true,
  },
  examples: [
    {
      title: 'Trigger',
      code: 'const { toast } = useToast()\ntoast({ title: "Saved", variant: "success" })',
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  tags: ['overlay', 'notification', 'feedback'],
  intent: {
    whenToUse: [
      'Confirming that a background or just-completed action succeeded or failed (e.g. "Saved")',
      'Brief, transient feedback that should auto-dismiss without interrupting the task',
      'Non-blocking notifications that can stack and disappear on their own',
    ],
    whenNotToUse: [
      'A persistent, inline message tied to a specific region of the page — use Alert',
      'Feedback that requires the user to acknowledge or decide before continuing — use Modal or AlertDialog',
    ],
    antiPatterns: [
      {
        bad: 'toast({ title: "Delete this account?", duration: 0 })',
        good: '<AlertDialog title="Delete this account?" />',
        why: 'Toasts auto-dismiss and are easy to miss; a destructive decision needs a blocking dialog the user must confirm',
      },
    ],
    related: [
      {
        name: 'Alert',
        relationship: 'alternative',
        reason: 'Use for persistent inline status that stays until resolved',
      },
      {
        name: 'Modal',
        relationship: 'alternative',
        reason: 'Use when the user must acknowledge before proceeding',
      },
    ],
    a11yRationale:
      'Toasts render into a labelled region; non-critical ones use role="status" with aria-live="polite", while destructive variants escalate to role="alert" with aria-live="assertive" so urgency is conveyed without stealing focus.',
    content: {
      tone: 'Short, past-tense outcome for the title; optional one-line detail in the description',
      notes:
        'Title should read on its own (e.g. "Saved"); avoid stuffing actions into a transient toast',
    },
    flexibility: [
      {
        area: 'variant',
        level: 'strict',
        note: 'The Tone vocabulary (neutral | info | success | warning | danger, plus aliases) — drives color and live-region urgency',
      },
      {
        area: 'duration',
        level: 'flexible',
        note: 'Consumer can tune auto-dismiss timing (default 5000ms)',
      },
    ],
  },
}
