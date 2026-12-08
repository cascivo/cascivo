import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'HeaderPanel',
  description:
    'Non-modal panel anchored below the shell header at the inline-end edge — hosts notifications, app switcher, user settings',
  category: 'navigation',
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'div',
      local: 'panel',
      role: 'region',
      data: { 'data-state': ['open', 'closed'] },
      aria: ['aria-label'],
      children: ['header', 'body'],
    },
    parts: {
      header: { element: 'div', children: ['title', 'close'] },
      title: { element: 'span', children: ['$text'] },
      close: { element: 'button', aria: ['aria-label'] },
      body: { element: 'div', children: ['$slot'] },
    },
  },
  states: ['open', 'closed'],
  variants: [],
  sizes: [],
  props: [
    { name: 'open', type: 'boolean', required: true, description: 'Controlled open state' },
    {
      name: 'onClose',
      type: '() => void',
      required: false,
      description: 'Called on close button click or light-dismiss',
    },
    {
      name: 'onOpenChange',
      description: 'Called with the next open state when it changes.',
      type: '(open: boolean) => void',
      required: false,
    },
    {
      name: 'label',
      nameVisibility: 'visible',
      type: 'string',
      required: true,
      description: 'Accessible label for the region (shown as header title)',
    },
    {
      name: 'children',
      description: 'Content rendered inside the component.',
      type: 'ReactNode',
      required: true,
    },
    { name: 'labels', type: 'HeaderPanelLabels', required: false, description: 'i18n overrides' },
    {
      name: 'className',
      description: 'Additional CSS class names merged onto the root element.',
      type: 'string',
      required: false,
    },
  ],
  tokens: [
    '--cascivo-shell-header-block-size',
    '--cascivo-shell-panel-inline-size',
    '--cascivo-color-surface',
    '--cascivo-color-border',
    '--cascivo-shadow-md',
    '--cascivo-motion-enter',
  ],
  accessibility: {
    role: 'region',
    wcag: '2.2-AA',
    keyboard: ['Escape', 'Tab'],
  },
  examples: [
    {
      title: 'Notification panel',
      code: `<HeaderPanel open={open} onClose={() => setOpen(false)} label="Notifications">
  <p>3 unread messages</p>
</HeaderPanel>`,
      description: 'Pair with a ShellHeader action: action active=open, onAction toggles open',
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  tags: ['navigation', 'panel', 'shell', 'console', 'overlay', 'notifications'],
  intent: {
    whenToUse: [
      'Hosting a non-modal panel anchored under the shell header (notifications, switcher, settings)',
      'Showing supplementary content triggered by a ShellHeader icon action',
      'Light-dismiss content that should not block the rest of the app',
    ],
    whenNotToUse: [
      'Content that must block interaction until resolved — use Modal',
      'A small contextual menu attached to a trigger — use Dropdown or Popover',
    ],
    antiPatterns: [
      {
        bad: 'Using HeaderPanel for a blocking confirmation',
        good: '<Modal> or <AlertDialog> for decisions that must block',
        why: 'HeaderPanel is non-modal and light-dismissable; blocking flows need modal semantics',
      },
    ],
    related: [
      {
        name: 'ShellHeader',
        relationship: 'pairs-with',
        reason: 'Opened by a ShellHeader action whose active state mirrors the panel open state',
      },
      {
        name: 'Switcher',
        relationship: 'contains',
        reason: 'A Switcher commonly lives inside a HeaderPanel',
      },
    ],
    a11yRationale:
      'role="region" with the label prop names the panel as a landmark; Escape closes it and focus is managed so keyboard users can dismiss it without a mouse',
    flexibility: [
      {
        area: 'content',
        level: 'flexible',
        note: 'Children are arbitrary panel content',
      },
      {
        area: 'token names',
        level: 'strict',
        note: 'Surface, shadow, and sizing must resolve to --cascivo-* shell tokens',
      },
    ],
  },
}
