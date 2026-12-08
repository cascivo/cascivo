import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'AlertDialog',
  description: 'Confirmation dialog requiring explicit user action; no light-dismiss',
  category: 'overlay',
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'dialog',
      local: 'dialog',
      role: 'alertdialog',
      data: { 'data-state': ['open', 'closed'], 'data-variant': ['default', 'destructive'] },
      aria: ['aria-modal', 'aria-labelledby', 'aria-describedby'],
      children: ['content'],
    },
    parts: {
      content: { element: 'div', children: ['title', 'description', 'actions'] },
      title: { element: 'p', children: ['$text'] },
      description: { element: 'p', children: ['$text'] },
      actions: { element: 'div', children: ['cancel', 'confirm'] },
      cancel: { element: 'button', children: ['$text'] },
      confirm: { element: 'button', children: ['$text'] },
    },
  },
  states: ['open', 'closed'],
  variants: ['default', 'destructive'],
  sizes: [],
  props: [
    {
      name: 'open',
      description: 'Whether the component is open (controlled).',
      type: 'boolean',
      required: true,
    },
    {
      name: 'title',
      description: 'Title text for the component.',
      type: 'string',
      required: true,
    },
    {
      name: 'description',
      description: 'Supporting description text.',
      type: 'string',
      required: true,
    },
    {
      name: 'onConfirm',
      description: 'Called when the confirm button is activated.',
      type: '() => void',
      required: true,
    },
    {
      name: 'onCancel',
      description: 'Called when the cancel button is activated.',
      type: '() => void',
      required: false,
    },
    {
      name: 'onOpenChange',
      description:
        'Called with the next open state when it changes; fires `false` after onConfirm or onCancel.',
      type: '(open: boolean) => void',
      required: false,
    },
    {
      name: 'labels',
      description: 'Overrides for the component’s user-visible strings (i18n).',
      type: 'AlertDialogLabels',
      required: false,
    },
    {
      name: 'variant',
      description:
        '`destructive` styles the confirm button as a danger action; `default` styles it as the primary action. Use `destructive` for anything that deletes.',
      type: "'destructive' | 'default'",
      required: false,
      default: 'default',
    },
  ],
  tokens: [
    '--cascivo-color-surface',
    '--cascivo-color-border',
    '--cascivo-radius-lg',
    '--cascivo-shadow-xl',
    '--cascivo-motion-enter',
    '--cascivo-motion-exit',
    '--cascivo-color-accent',
    '--cascivo-color-destructive',
  ],
  accessibility: {
    role: 'alertdialog',
    wcag: '2.2-AA',
    keyboard: ['Tab', 'Shift+Tab', 'Enter', 'Space'],
  },
  examples: [
    {
      title: 'Destructive confirm',
      code: `<AlertDialog
  open={isOpen}
  variant="destructive"
  title="Delete project?"
  description="This permanently removes the project and cannot be undone."
  onConfirm={remove}
  onCancel={() => setIsOpen(false)}
/>`,
    },
    {
      title: 'Custom action labels',
      code: `<AlertDialog
  open={isOpen}
  title="Sign out?"
  description="Unsaved changes will be lost."
  labels={{ confirm: 'Sign out', cancel: 'Stay' }}
  onConfirm={signOut}
  onCancel={() => setIsOpen(false)}
/>`,
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  tags: ['overlay', 'dialog', 'confirm', 'destructive'],
  intent: {
    whenToUse: [
      'Confirming a destructive or irreversible action (delete, overwrite, sign out) before it happens',
      'Interrupting a flow to force an explicit decision the user must acknowledge',
    ],
    whenNotToUse: [
      'Showing non-critical information or forms — use Modal, which supports light-dismiss and arbitrary content',
      'Confirming a low-stakes action where an undoable Toast is friendlier and less interruptive',
    ],
    antiPatterns: [
      {
        bad: 'Using AlertDialog for a multi-field form or rich content',
        good: 'Use Modal for content; reserve AlertDialog for a title + description + confirm/cancel decision',
        why: 'AlertDialog only renders a title, description, and two action buttons, and is role="alertdialog" with no light-dismiss — it is built to demand a yes/no answer, not host content',
      },
      {
        bad: 'Adding a backdrop/Escape close to dismiss the dialog without choosing',
        why: 'It is a modal <dialog> whose Escape/cancel request is prevented on purpose, so it cannot be dismissed without choosing — closing must go through onConfirm/onCancel so the decision is always explicit',
      },
    ],
    related: [
      {
        name: 'Modal',
        relationship: 'alternative',
        reason:
          'Use for general dialogs with content and light-dismiss; AlertDialog is the must-acknowledge confirm',
      },
      {
        name: 'Toast',
        relationship: 'alternative',
        reason:
          'Prefer an undoable Toast for reversible low-stakes actions instead of a blocking confirm',
      },
      {
        name: 'Button',
        relationship: 'pairs-with',
        reason: 'A Button typically triggers the action that opens the AlertDialog',
      },
    ],
    a11yRationale:
      'A native <dialog> opened with showModal() and role="alertdialog", with labelled/described-by wiring so assistive tech announces it as an interruptive decision; the browser traps Tab inside it and makes the page behind it inert, focus moves to the cancel button on open so the safe default is selected, Escape is prevented so the decision cannot be skipped, and focus returns to the opener on close',
    content: {
      tone: 'Direct and specific — name the exact consequence',
      notes:
        'Title states the action ("Delete project?"); description states what is lost and whether it is reversible; confirm label is the verb ("Delete"), not "OK"',
    },
    flexibility: [
      {
        area: 'dismiss behavior',
        level: 'strict',
        note: 'No light-dismiss — closing must go through onConfirm/onCancel',
      },
      {
        area: 'action labels',
        level: 'flexible',
        note: 'confirm/cancel copy overridable via labels; defaults come from the i18n catalog',
      },
      {
        area: 'token names',
        level: 'strict',
        note: 'Visual styling resolves to semantic --cascivo-color-* tokens; destructive variant uses --cascivo-color-destructive',
      },
    ],
  },
}
