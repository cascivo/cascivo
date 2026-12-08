import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'RatingGroup',
  description: 'Star rating input with accessible radio group pattern',
  category: 'inputs',
  // The stars are buttons with role=radio, not native inputs, so no rating can be set without
  // JS.
  clientJs: 'required',
  contractTier: 'native',
  anatomy: {
    root: {
      element: 'div',
      local: 'wrapper',
      role: 'radiogroup',
      data: { 'data-size': ['sm', 'md', 'lg'] },
      children: ['star'],
      // One star per `max`, in a loop.
      emit: 'manual',
    },
    parts: {
      star: {
        element: 'button',
        role: 'radio',
        data: { 'data-filled': [''], 'data-value': 'number' },
        aria: ['aria-checked', 'aria-label'],
      },
    },
  },
  states: ['idle', 'disabled', 'readOnly'],
  variants: [],
  sizes: ['sm', 'md', 'lg'],
  props: [
    { name: 'value', description: 'The controlled value.', type: 'number', required: false },
    {
      name: 'defaultValue',
      description: 'Initial value when uncontrolled (no `value`). Read once, at mount.',
      type: 'number',
      required: false,
      default: '0',
    },
    {
      name: 'onValueChange',
      description: 'Called with the new value when it changes.',
      type: '(v: number) => void',
      required: false,
    },
    {
      name: 'max',
      description: 'Maximum allowed value.',
      type: 'number',
      required: false,
      default: '5',
    },
    {
      name: 'size',
      description: "Visual size of the component (e.g. 'sm', 'md', 'lg').",
      type: "'sm' | 'md' | 'lg'",
      required: false,
      default: 'md',
    },
    {
      name: 'disabled',
      description: 'When true, disables the control and removes it from the tab order.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'readOnly',
      description: 'When true, the value is shown but cannot be edited.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'labels',
      description: 'Overrides for the component’s user-visible strings (i18n).',
      type: 'RatingGroupLabels',
      required: false,
    },
  ],
  tokens: [
    '--cascivo-color-warning',
    '--cascivo-color-border-strong',
    '--cascivo-color-accent',
    '--cascivo-radius-sm',
  ],
  accessibility: {
    role: 'radiogroup',
    wcag: '2.2-AA',
    keyboard: ['Tab', 'Space', 'Enter'],
  },
  examples: [
    { title: 'Basic', code: '<RatingGroup value={3} onValueChange={() => {}} />' },
    { title: 'Read only', code: '<RatingGroup value={4} readOnly />' },
  ],
  dependencies: ['@cascivo/core'],
  tags: ['form', 'rating', 'stars', 'input', 'feedback'],
  intent: {
    whenToUse: [
      'Capturing a discrete subjective rating on a small fixed scale (e.g. 1–5 stars)',
      'Displaying an existing rating read-only as a compact star summary',
    ],
    whenNotToUse: [
      'Choosing along a continuous or large numeric range — use Slider',
      'Entering an exact bounded number with steppers — use NumberInput',
      'A non-rating single choice among labeled options — use Radio or SegmentedControl',
    ],
    antiPatterns: [
      {
        bad: '<Slider min={1} max={5} step={1} /> labeled as a star rating',
        good: '<RatingGroup value={rating} onValueChange={setRating} />',
        why: 'A slider communicates a continuous magnitude; RatingGroup uses radio semantics so each star is an exclusive discrete choice announced as "N of M stars"',
      },
    ],
    related: [
      {
        name: 'Slider',
        relationship: 'alternative',
        reason: 'Use for continuous or larger numeric ranges',
      },
      {
        name: 'NumberInput',
        relationship: 'alternative',
        reason: 'Use when an exact typed number is needed rather than a rating',
      },
    ],
    a11yRationale:
      'Each star is a <button role="radio"> inside a role="radiogroup" with aria-checked on the selected value and an aria-label like "3 of 5 stars"; when readOnly or disabled the stars drop out of the tab order so a non-interactive rating is not announced as actionable.',
    flexibility: [
      {
        area: 'token names',
        level: 'strict',
        note: 'Star styling must resolve to the listed --cascivo-* tokens',
      },
      {
        area: 'scale and labels',
        level: 'flexible',
        note: 'max sets the scale and labels.rating customizes the per-star announcement',
      },
    ],
  },
}
