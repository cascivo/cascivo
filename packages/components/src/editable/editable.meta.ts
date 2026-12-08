import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Editable',
  description: 'Inline click-to-edit text field',
  category: 'inputs',
  // The text renders, but click-to-edit is the feature and it needs JS.
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'div',
      local: 'wrapper',
      data: { 'data-disabled': 'string' },
      modifiers: { editing: 'isEditing' },
      children: ['input', 'preview'],
    },
    parts: {
      // Editing mode renders the input; otherwise the preview button.
      input: { element: 'input', aria: ['aria-label', 'aria-labelledby', 'aria-describedby'] },
      preview: {
        element: 'button',
        aria: ['aria-label', 'aria-labelledby', 'aria-describedby'],
        children: ['preview-text', 'edit-icon'],
      },
      'preview-text': { element: 'span', children: ['$text', 'placeholder'] },
      placeholder: { element: 'span', children: ['$text'] },
      'edit-icon': { element: 'span', aria: ['aria-hidden'] },
    },
  },
  states: ['preview', 'editing', 'disabled'],
  variants: [],
  sizes: [],
  props: [
    { name: 'value', description: 'The controlled value.', type: 'string', required: false },
    {
      name: 'defaultValue',
      description: 'Initial value when uncontrolled (no `value`). Read once, at mount.',
      type: 'string',
      required: false,
      default: "''",
    },
    {
      name: 'onValueChange',
      description: 'Called with the new value when it changes.',
      type: '(v: string) => void',
      required: false,
    },
    {
      name: 'placeholder',
      description: 'Placeholder text shown when the field is empty.',
      type: 'string',
      required: false,
    },
    {
      name: 'disabled',
      description: 'When true, disables the control and removes it from the tab order.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'submitOnBlur',
      description: 'When true, commits the edit when the field loses focus.',
      type: 'boolean',
      required: false,
      default: 'true',
    },
    {
      name: 'onCancel',
      description: 'Called when the edit is cancelled.',
      type: '() => void',
      required: false,
    },
    {
      name: 'id',
      description:
        'Id for the **focusable control** (not the wrapper), so a `<label for>` names what actually takes focus. `Field` supplies this automatically.',
      type: 'string',
      required: false,
    },
    {
      name: 'aria-labelledby',
      description:
        "Wired automatically by a wrapping `Field` — its label id, forwarded to the focusable control so the Field's label names it.",
      type: 'string',
      required: false,
    },
    {
      name: 'aria-describedby',
      description:
        'Wired automatically by a wrapping `Field` — the ids of its hint/error text, forwarded to the focusable control so the supporting text is announced.',
      type: 'string',
      required: false,
    },
    {
      name: 'aria-invalid',
      description: 'Wired automatically by a wrapping `Field` when it is in an error state.',
      type: 'boolean',
      required: false,
    },
  ],
  tokens: [
    '--cascivo-color-surface',
    '--cascivo-color-border',
    '--cascivo-color-accent',
    '--cascivo-color-text',
    '--cascivo-color-text-muted',
    '--cascivo-color-bg-subtle',
    '--cascivo-radius-sm',
    '--cascivo-focus-ring',
  ],
  accessibility: {
    role: 'button',
    wcag: '2.2-AA',
    keyboard: ['Enter', 'Escape'],
  },
  examples: [
    { title: 'Basic', code: '<Editable value="Click to edit" onValueChange={() => {}} />' },
    {
      title: 'With placeholder',
      code: '<Editable value="" onValueChange={() => {}} placeholder="Enter text" />',
    },
  ],
  dependencies: ['@cascivo/core'],
  tags: ['form', 'editable', 'inline', 'input', 'text'],
  intent: {
    whenToUse: [
      'Editing a single piece of text in place where the value is normally read-only — titles, names, labels',
      'Keeping the page layout stable: the preview and the edit input occupy the same spot',
      'Letting users opt into editing by clicking, without a separate edit mode or form',
    ],
    whenNotToUse: [
      'A field that is always meant to be edited — use Input inside a Form instead',
      'Multi-line or rich text — this is a single-line input only',
      'Collecting several related values at once — use a Form with grouped fields',
    ],
    antiPatterns: [
      {
        bad: '<Editable value={email} onValueChange={save} /> as a primary form control',
        good: '<Input label="Email" value={email} onChange={...} />',
        why: 'Inline edit hides the affordance behind a click; required form fields should be visibly editable from the start',
      },
    ],
    related: [
      {
        name: 'Input',
        relationship: 'alternative',
        reason: 'Use Input when the field is always editable rather than click-to-reveal',
      },
    ],
    a11yRationale:
      'The preview renders as a real <button> so it is keyboard-focusable and announces as an actionable control; while editing, Enter confirms and Escape cancels, and focus is moved into the input and its text selected so keyboard users can immediately type.',
    content: {
      tone: 'Placeholder describes the value, not the action',
      notes: 'Sentence case; e.g. "Enter title" not "Click to edit"',
    },
    flexibility: [
      {
        area: 'token names',
        level: 'strict',
        note: 'Visual styling must resolve to the listed --cascivo-* surface/border/accent/text tokens',
      },
      {
        area: 'placeholder copy',
        level: 'flexible',
        note: 'Free, within tone guidance',
      },
      {
        area: 'submit-on-blur behavior',
        level: 'flexible',
        note: 'submitOnBlur toggles whether blurring confirms or cancels the edit',
      },
    ],
  },
}
