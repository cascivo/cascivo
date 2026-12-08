import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Modal',
  description: 'Accessible dialog overlay using native <dialog> element',
  category: 'overlay',
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'dialog',
      local: 'dialog',
      data: {
        'data-size': ['sm', 'md', 'lg'],
        'data-draggable': ['true'],
        // Empty string when `ai` is truthy, 'generating' while it streams.
        'data-ai': ['', 'generating'],
      },
      aria: ['aria-labelledby', 'aria-describedby'],
      children: ['panel'],
    },
    parts: {
      panel: { element: 'div', children: ['header', 'description', 'body', 'footer'] },
      header: {
        element: 'div',
        children: ['title', 'close'],
        when: 'title || onClose || onOpenChange',
      },
      title: { element: 'h2', children: ['$text'], when: 'title' },
      close: {
        element: 'button',
        aria: ['aria-label'],
        children: ['$text'],
        when: 'onClose || onOpenChange',
      },
      description: { element: 'p', children: ['$text'], when: 'description' },
      body: { element: 'div', data: { 'data-cascivo-modal-body': [''] }, children: ['$slot'] },
      footer: {
        element: 'div',
        data: { 'data-cascivo-modal-footer': [''] },
        children: ['$slot'],
        when: 'footer',
      },
    },
  },
  states: ['closed', 'open'],
  variants: [],
  sizes: ['sm', 'md', 'lg'],
  // Actions an agent may take, each mapped onto an existing prop (checked by agent-manifest.test.ts).
  agent: {
    actions: [
      { name: 'open', prop: 'open' },
      { name: 'close', prop: 'onClose' },
    ],
  },
  props: [
    {
      name: 'open',
      description: 'Whether the component is open (controlled).',
      type: 'boolean',
      required: false,
      default: 'false',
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
      type: 'string',
      required: false,
    },
    {
      name: 'description',
      description: 'Supporting description text.',
      type: 'string',
      required: false,
    },
    {
      name: 'size',
      description: "Visual size of the component (e.g. 'sm', 'md', 'lg').",
      type: "'sm' | 'md' | 'lg'",
      required: false,
      default: 'md',
    },
    {
      name: 'footer',
      description:
        'Dialog actions, rendered in a right-aligned row below the body and separated by a divider.',
      type: 'ReactNode',
      required: false,
    },
    {
      name: 'draggable',
      type: 'boolean',
      required: false,
      default: 'false',
      description: 'Allow dragging the dialog by its header',
    },
    {
      name: 'ai',
      type: "boolean | 'generating'",
      required: false,
      default: 'false',
      description:
        "AI presence: `true` gives the surface an AI-tinted edge and a soft aura, marking AI-generated content; `'generating'` adds a pulsing inner glow while AI is still producing it (stops under reduced motion). Visual only — pair it with an AiBadge so the provenance is also text.",
    },
    {
      name: 'children',
      type: 'ReactNode',
      required: false,
      description: 'Modal body content',
    },
  ],
  tokens: [
    '--cascivo-color-surface-overlay',
    '--cascivo-color-border',
    '--cascivo-radius-modal',
    '--cascivo-shadow-xl',
    '--cascivo-focus-ring',
    '--cascivo-dialog-body-gap',
  ],
  accessibility: {
    role: 'dialog',
    wcag: '2.2-AA',
    keyboard: ['Escape', 'Tab', 'Shift+Tab'],
    apgPattern: 'dialog-modal',
    reducedMotion: true,
    forcedColors: true,
  },
  examples: [
    {
      title: 'Basic modal',
      code: `<Modal open={isOpen} onClose={() => setIsOpen(false)} title="Confirm action">\n  <p>Are you sure?</p>\n</Modal>`,
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  styleHooks: ['data-cascivo-modal-body', 'data-cascivo-modal-footer'],
  tags: ['overlay', 'dialog', 'popup', 'ai'],
  intent: {
    whenToUse: [
      'Presenting focused content or a task that must interrupt the current flow',
      'Confirmations and forms that require the user to act before continuing',
      'Cases needing a modal backdrop, focus trap, and Escape-to-close from the native <dialog>',
    ],
    whenNotToUse: [
      'Anchored, non-modal content next to a trigger — use Popover',
      'A side panel or drawer for secondary content — use Sheet',
      'A destructive confirmation with a clear yes/no decision — use AlertDialog',
    ],
    antiPatterns: [
      {
        bad: 'Rendering <Modal> mounted but driving visibility with CSS display',
        good: 'Control visibility with the open prop',
        why: 'The open prop drives showModal()/close() on the native dialog, which manages the top layer, backdrop, and focus trap; hiding with CSS breaks all three',
      },
    ],
    related: [
      {
        name: 'AlertDialog',
        relationship: 'alternative',
        reason:
          'Use AlertDialog for a focused confirm/cancel decision, especially destructive ones',
      },
      {
        name: 'Sheet',
        relationship: 'alternative',
        reason: 'Use Sheet for an edge-anchored drawer rather than a centered dialog',
      },
      {
        name: 'Popover',
        relationship: 'alternative',
        reason: 'Use Popover for lightweight, non-modal content anchored to a trigger',
      },
    ],
    a11yRationale:
      'Built on the native <dialog> element so showModal() provides a real focus trap, top-layer rendering, and inert background for free; role="dialog" plus aria-labelledby/aria-describedby tie the title and description to the dialog, and Escape closes via the platform.',
    content: {
      tone: 'Clear title naming the task; concise body',
      notes: 'Title is a noun phrase; the close control label comes from the i18n catalog',
    },
    flexibility: [
      {
        area: 'token names',
        level: 'strict',
        note: 'Overlay surface, border, radius, shadow, and focus-ring must resolve to the listed --cascivo-* tokens',
      },
      {
        area: 'size',
        level: 'flexible',
        note: 'sm | md | lg, defaulting to md',
      },
      {
        area: 'title / description / body',
        level: 'flexible',
        note: 'All optional; body accepts arbitrary children',
      },
    ],
  },
}
