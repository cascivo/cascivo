import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Tag',
  description: 'Compact chip for labeling, categorizing, or filtering content',
  category: 'display',
  // The chip and its label render; only the optional dismiss button needs JS.
  clientJs: 'enhancement',
  contractTier: 'static',
  anatomy: {
    root: {
      element: 'span',
      data: {
        'data-variant': ['default', 'info', 'success', 'warning', 'error'],
        'data-size': ['sm', 'md'],
      },
      children: ['$slot', 'dismiss'],
      emit: 'auto',
    },
    parts: {
      dismiss: { element: 'button', aria: ['aria-label'], children: ['$text'], when: 'onDismiss' },
    },
  },
  states: [],
  variants: ['default', 'info', 'success', 'warning', 'error'],
  sizes: ['sm', 'md'],
  props: [
    {
      name: 'variant',
      description:
        "Severity tone. Accepts the catalog-wide `Tone` vocabulary (`neutral | info | success | warning | danger`) plus Tag's historical spellings (`default` → neutral, `error`/`destructive` → danger).",
      type: "'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'destructive' | 'error' | 'default'",
      required: false,
      default: 'default',
    },
    {
      name: 'size',
      description: "Visual size of the component (e.g. 'sm', 'md', 'lg').",
      type: "'sm' | 'md'",
      required: false,
      default: 'md',
    },
    {
      name: 'onDismiss',
      type: '() => void',
      required: false,
      description: 'When provided, renders a trailing remove button inside the chip',
    },
    {
      name: 'dismissLabel',
      description: 'Accessible label for the dismiss button.',
      type: 'string',
      required: false,
      default: 'Remove',
    },
    {
      name: 'children',
      type: 'ReactNode',
      required: false,
      description: 'Tag label',
    },
  ],
  tokens: [
    '--cascivo-color-bg-subtle',
    '--cascivo-color-text-subtle',
    '--cascivo-color-info',
    '--cascivo-color-info-subtle',
    '--cascivo-color-success',
    '--cascivo-color-success-subtle',
    '--cascivo-color-warning',
    '--cascivo-color-warning-subtle',
    '--cascivo-color-destructive',
    '--cascivo-color-destructive-subtle',
    '--cascivo-radius-badge',
    '--cascivo-focus-ring',
  ],
  accessibility: { role: 'none', wcag: '2.2-AA', keyboard: ['Enter', 'Space'] },
  examples: [
    { title: 'Default', code: '<Tag>Design</Tag>' },
    { title: 'Success', code: '<Tag variant="success">Approved</Tag>' },
    {
      title: 'Dismissible',
      code: '<Tag onDismiss={() => removeFilter()}>Filter: Active</Tag>',
      description: 'Renders a trailing remove button labeled by dismissLabel',
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  tags: ['chip', 'label', 'filter', 'category'],
  intent: {
    whenToUse: [
      'Labeling, categorizing, or filtering content with a compact chip',
      'Representing a removable selection or active filter (onDismiss)',
      'Showing a set of keywords or attributes on an item',
    ],
    whenNotToUse: [
      'A static, non-interactive status label — use Badge',
      'A live system state with a dot — use Status',
    ],
    antiPatterns: [
      {
        bad: 'Using Badge with a custom close button to make it removable',
        good: '<Tag onDismiss={remove}> which renders a proper labeled remove button',
        why: 'Tag provides accessible dismiss semantics; bolting interactivity onto Badge skips that',
      },
    ],
    related: [
      {
        name: 'Badge',
        relationship: 'alternative',
        reason: 'Badge is the static, non-interactive counterpart',
      },
      {
        name: 'TagsInput',
        relationship: 'contained-by',
        reason: 'TagsInput renders Tags for each entered value',
      },
    ],
    a11yRationale:
      'When dismissible, the remove control is a real button with a label (dismissLabel) so keyboard users can remove it via Enter/Space; color variants are reinforced by text, not hue alone',
    content: {
      tone: 'Short noun labels',
      notes: 'dismissLabel should name what is removed',
    },
    flexibility: [
      {
        area: 'variant and dismissibility',
        level: 'flexible',
        note: 'onDismiss is optional; variant matches semantic meaning',
      },
      {
        area: 'token names',
        level: 'strict',
        note: 'Variant colors must resolve to --cascivo-color-*-subtle tokens',
      },
    ],
  },
}
