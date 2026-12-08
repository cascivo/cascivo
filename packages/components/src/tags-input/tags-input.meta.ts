import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'TagsInput',
  description: 'Free-form multi-value chip input',
  category: 'inputs',
  // Adding and removing chips is the component; with JS off the value cannot change.
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'div',
      local: 'wrapper',
      data: { 'data-disabled': 'boolean' },
      children: ['tag', 'input'],
    },
    parts: {
      tag: {
        element: 'span',
        data: { 'data-state': ['invalid'] },
        children: ['$text', 'dismiss'],
      },
      dismiss: { element: 'button', aria: ['aria-label'], children: ['$text'] },
      input: {
        element: 'input',
        aria: ['aria-labelledby', 'aria-describedby', 'aria-invalid', 'aria-label'],
      },
    },
  },
  states: ['idle', 'focused', 'disabled'],
  variants: [],
  sizes: [],
  props: [
    { name: 'value', description: 'The controlled value.', type: 'string[]', required: false },
    {
      name: 'defaultValue',
      description: 'Initial value when uncontrolled (no `value`). Read once, at mount.',
      type: 'string[]',
      required: false,
      default: '[]',
    },
    {
      name: 'onValueChange',
      description: 'Called with the new value when it changes.',
      type: '(v: string[]) => void',
      required: false,
    },
    {
      name: 'placeholder',
      description: 'Placeholder text shown when the field is empty.',
      type: 'string',
      required: false,
    },
    {
      name: 'validate',
      description: 'Returns whether a candidate tag is allowed.',
      type: '(tag: string) => boolean',
      required: false,
    },
    { name: 'max', description: 'Maximum allowed value.', type: 'number', required: false },
    {
      name: 'disabled',
      description: 'When true, disables the control and removes it from the tab order.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'id',
      description:
        'Id for the **inner text input** — the focusable control, so a `<label for>` names the thing that actually takes focus. `Field` supplies this automatically.',
      type: 'string',
      required: false,
    },
    {
      name: 'ariaLabel',
      description:
        'Invisible accessible name for the tag entry field. Use when no visible label names it; inside a `Field` it is not needed, as the Field label is wired through automatically.',
      type: 'string',
      required: false,
      nameVisibility: 'invisible',
    },
    {
      name: 'label',
      description:
        'Alias of `ariaLabel` — the same invisible accessible name under the other spelling. Not rendered.',
      type: 'string',
      required: false,
      nameVisibility: 'invisible',
    },
  ],
  tokens: [
    '--cascivo-color-surface',
    '--cascivo-color-border',
    '--cascivo-color-accent',
    '--cascivo-color-destructive',
    '--cascivo-color-bg-subtle',
    '--cascivo-radius-input',
    '--cascivo-radius-full',
    '--cascivo-focus-ring',
  ],
  accessibility: {
    role: 'textbox',
    wcag: '2.2-AA',
    keyboard: ['Enter', ',', 'Backspace'],
  },
  examples: [
    {
      title: 'Basic',
      code: `<TagsInput value={['react', 'vue']} onValueChange={() => {}} placeholder="Add tag…" />`,
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  tags: ['form', 'tags', 'chips', 'multi', 'input'],
  intent: {
    whenToUse: [
      'Collecting an open-ended set of free-text values the user types themselves (keywords, emails, labels)',
      'Each entry should appear as a removable chip and there is no fixed list to pick from',
      'You need per-tag validation or a cap on how many entries are allowed',
    ],
    whenNotToUse: [
      'Values come from a fixed, known list — use MultiSelect',
      'Only a single line of free text is needed — use Input',
    ],
    antiPatterns: [
      {
        bad: '<TagsInput value={selectedRoles} ... /> // roles are a fixed enum',
        good: '<MultiSelect options={roleOptions} />',
        why: 'Free-text entry invites typos and inconsistent values when the set is actually constrained; pick from options instead',
      },
    ],
    related: [
      {
        name: 'MultiSelect',
        relationship: 'alternative',
        reason: 'Use when values come from a fixed list rather than free text',
      },
      {
        name: 'Input',
        relationship: 'alternative',
        reason: 'Use for a single free-text value with no chips',
      },
    ],
    a11yRationale:
      'The typing surface is a real <input> and each tag exposes a dedicated remove button with an aria-label naming the tag, so screen-reader users can both add (Enter/comma) and delete (Backspace or the button) without ambiguity.',
    content: {
      tone: 'Short, lowercase tag tokens; placeholder is an invite to add',
      notes: 'Placeholder defaults from the i18n catalog and only shows while empty',
    },
    flexibility: [
      {
        area: 'tag values',
        level: 'flexible',
        note: 'Free text, optionally constrained by the validate predicate and max count',
      },
      {
        area: 'commit keys',
        level: 'strict',
        note: 'Enter and comma commit a tag; Backspace on empty removes the last — fixed interaction contract',
      },
    ],
  },
}
