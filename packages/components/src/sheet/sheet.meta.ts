import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Sheet',
  description: 'Slide-in panel from any edge, using popover=manual and @starting-style animations',
  category: 'overlay',
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'div',
      local: 'sheet',
      role: 'dialog',
      data: { 'data-state': ['open', 'closed'], 'data-side': ['start', 'end', 'top', 'bottom'] },
      aria: ['aria-modal', 'aria-labelledby'],
      children: ['header', 'body'],
    },
    parts: {
      header: { element: 'div', children: ['title', 'close'] },
      title: { element: 'span', children: ['$slot'] },
      close: { element: 'button', aria: ['aria-label'], children: ['$text'] },
      body: { element: 'div', data: { 'data-cascivo-sheet-body': 'string' }, children: ['$slot'] },
    },
  },
  states: ['open', 'closed'],
  variants: [],
  sizes: [],
  props: [
    {
      name: 'open',
      description: 'Whether the component is open (controlled).',
      type: 'boolean',
      required: true,
    },
    {
      name: 'onClose',
      description: 'Called when the component is closed.',
      type: '() => void',
      required: false,
    },
    {
      name: 'onOpenChange',
      description: 'Called with the next open state when it changes.',
      type: '(open: boolean) => void',
      required: false,
    },
    {
      name: 'title',
      description: 'Title text for the component.',
      type: 'React.ReactNode',
      required: false,
    },
    {
      name: 'side',
      description:
        'Edge the sheet slides in from: `end` (the inline end — right in LTR), `start`, `top` or `bottom`.',
      type: "'start' | 'end' | 'top' | 'bottom'",
      required: false,
      default: 'end',
    },
  ],
  tokens: [
    '--cascivo-dialog-body-gap',
    '--cascivo-color-surface',
    '--cascivo-color-border',
    '--cascivo-radius-lg',
    '--cascivo-shadow-xl',
    '--cascivo-motion-enter',
    '--cascivo-motion-exit',
  ],
  accessibility: {
    role: 'dialog',
    wcag: '2.2-AA',
    keyboard: ['Escape', 'Tab', 'Shift+Tab'],
  },
  examples: [
    {
      title: 'Basic',
      code: `<Sheet open={isOpen} onClose={() => setIsOpen(false)} title="Filters">
  <FilterForm />
</Sheet>`,
    },
    {
      title: 'Bottom sheet',
      code: `<Sheet open={isOpen} onClose={close} side="bottom" title="Share">
  <ShareOptions />
</Sheet>`,
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  styleHooks: ['data-cascivo-sheet-body'],
  tags: ['overlay', 'drawer', 'panel', 'slide'],
  intent: {
    whenToUse: [
      'Showing secondary content or a form in a panel that slides in from a screen edge',
      'Navigation, filters, or detail views that benefit from full-height side space without leaving the page',
      'Mobile-friendly drawers where a centered modal would feel cramped',
    ],
    whenNotToUse: [
      'A short confirmation or focused decision — use Modal or AlertDialog',
      'Small contextual content anchored to a trigger — use Popover',
    ],
    antiPatterns: [
      {
        bad: '<Sheet title="Delete item?">Are you sure?</Sheet>',
        good: '<AlertDialog title="Delete item?" />',
        why: 'A full edge-to-edge panel is overkill for a yes/no decision; AlertDialog is the right scale and semantics',
      },
    ],
    related: [
      {
        name: 'Modal',
        relationship: 'alternative',
        reason: 'Use for centered, focused dialogs rather than edge panels',
      },
      {
        name: 'Popover',
        relationship: 'alternative',
        reason: 'Use for small content anchored to a trigger element',
      },
    ],
    a11yRationale:
      'Uses popover="manual" with role="dialog" and aria-modal so it is announced as a modal surface; when a title is provided it labels the dialog via aria-labelledby (so rich title nodes stay accessible), and Escape/Tab handling comes from the popover platform behavior.',
    flexibility: [
      {
        area: 'side',
        level: 'strict',
        note: 'Limited to start | end | top | bottom — drives the slide direction and animation',
      },
      {
        area: 'body content',
        level: 'flexible',
        note: 'Any children; consumer owns the panel contents',
      },
    ],
  },
}
