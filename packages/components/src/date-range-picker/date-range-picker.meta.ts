import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'DateRangePicker',
  description: 'A dual-calendar picker for selecting a contiguous date range.',
  category: 'inputs',
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'div',
      local: 'wrapper',
      data: { 'data-size': ['sm', 'md', 'lg'] },
      children: ['trigger', 'panel'],
    },
    parts: {
      trigger: {
        element: 'button',
        role: 'combobox',
        aria: ['aria-expanded', 'aria-haspopup', 'aria-controls', 'aria-label'],
        children: ['value', 'icon'],
      },
      value: { element: 'span', children: ['$text'], modifiers: { placeholder: '!displayValue' } },
      icon: { element: 'span', aria: ['aria-hidden'], children: ['$text'] },
      panel: {
        element: 'div',
        role: 'dialog',
        aria: ['aria-label'],
        data: { 'data-state': ['open', 'closed'] },
        children: ['presets', 'calendars', 'footer'],
      },
      presets: { element: 'div', when: 'presets', children: ['preset'] },
      preset: { element: 'button', children: ['$text'] },
      calendars: { element: 'div', children: ['calNav', '@calendar'] },
      calNav: { element: 'div', children: ['navButton'] },
      navButton: { element: 'button', aria: ['aria-label'], children: ['$text'] },
      footer: { element: 'div', children: ['clearBtn', 'applyBtn'] },
      clearBtn: { element: 'button', children: ['$text'] },
      applyBtn: { element: 'button', children: ['$text'] },
    },
  },
  states: ['default', 'open', 'selecting'],
  variants: [],
  sizes: ['sm', 'md', 'lg'],
  props: [
    {
      name: 'value',
      type: '{ start: Date; end: Date } | null',
      required: false,
      description: 'Controlled selected range',
    },
    {
      name: 'defaultValue',
      type: '{ start: Date; end: Date }',
      required: false,
      description: 'Uncontrolled initial range',
    },
    {
      name: 'onValueChange',
      type: '(range: { start: Date; end: Date }) => void',
      required: false,
      description: 'Called when a complete range is selected',
    },
    { name: 'min', type: 'Date', required: false, description: 'Earliest selectable date' },
    { name: 'max', type: 'Date', required: false, description: 'Latest selectable date' },
    {
      name: 'disabled',
      type: '(date: Date) => boolean',
      required: false,
      description: 'Predicate to disable individual days',
    },
    {
      name: 'presets',
      type: '{ label: string; range: { start: Date; end: Date } }[]',
      required: false,
      description: 'Quick-select preset ranges shown in a side column',
    },
    {
      name: 'locale',
      type: 'string',
      required: false,
      description: 'BCP-47 locale; defaults to the current i18n locale',
    },
    {
      name: 'placeholder',
      type: 'string',
      required: false,
      description: 'Empty-state trigger text',
    },
    {
      name: 'size',
      default: 'md',
      type: "'sm' | 'md' | 'lg'",
      required: false,
      description: 'Field/grid size',
    },
    {
      name: 'labels',
      type: 'DateRangePickerLabels',
      required: false,
      description: 'i18n label overrides',
    },
  ],
  tokens: [
    '--cascivo-calendar-bg',
    '--cascivo-calendar-day-selected-bg',
    '--cascivo-calendar-day-selected-fg',
    '--cascivo-calendar-range-bg',
  ],
  accessibility: {
    role: 'combobox',
    wcag: '2.2-AA',
    keyboard: [
      'Enter',
      'Space',
      'Escape',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Home',
      'End',
      'PageUp',
      'PageDown',
    ],
  },
  examples: [
    {
      title: 'Basic',
      code: '<DateRangePicker />',
      description: 'Uncontrolled dual-calendar range picker',
    },
    {
      title: 'With presets',
      code: '<DateRangePicker presets={[{ label: "Last 7 days", range: last7 }]} />',
      description: 'Quick-select common ranges',
    },
    {
      title: 'Constrained',
      code: '<DateRangePicker min={new Date(Date.UTC(2024, 0, 1))} max={new Date(Date.UTC(2024, 11, 31))} />',
      description: 'Limits the selectable dates',
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  registryDependencies: ['calendar'],
  tags: ['date', 'range', 'calendar', 'picker', 'input', 'form'],
  intent: {
    whenToUse: [
      'Selecting a contiguous start–end date range (reporting windows, bookings, filters)',
      'When two months visible at once and hover-preview of the in-between span aid selection',
    ],
    whenNotToUse: [
      'Picking a single date — use DatePicker or Calendar',
      'Selecting many non-contiguous dates — a range picker only models one continuous span',
    ],
    antiPatterns: [
      {
        bad: 'Emitting the range in click order, so onValueChange can fire with end before start',
        good: 'The two clicked dates are sorted before emitting, so start is always <= end',
        why: 'Consumers expect range.start <= range.end; an unsorted range breaks downstream comparisons and queries',
      },
    ],
    related: [
      {
        name: 'Calendar',
        relationship: 'contains',
        reason: 'Renders two Calendar instances side-by-side with synced navigation',
      },
      {
        name: 'DatePicker',
        relationship: 'alternative',
        reason: 'Use the single-date picker when only one date is needed',
      },
    ],
    a11yRationale:
      'The trigger is role="combobox" with aria-haspopup="dialog"/aria-expanded; the popover is a role="dialog" containing two Calendar grids, each an APG role="grid" with roving tabindex; selection is two clicks (first sets the pending start, second emits the sorted range; clicking the same day twice clears), and the hover/keyboard preview marks in-between cells with data-in-range; Escape and outside-click close the panel. The closed panel leaves layout (display: none), below 40rem viewport it is a full-width bottom sheet, and its months stack when the panel is narrower than 40rem (container query)',
    flexibility: [
      {
        area: 'range type',
        level: 'strict',
        note: 'value/defaultValue are { start: Date; end: Date } with native Date objects compared in UTC',
      },
      {
        area: 'presets',
        level: 'flexible',
        note: 'Optional preset ranges render as quick-select buttons in a side column',
      },
      {
        area: 'locale',
        level: 'flexible',
        note: 'Display, weekday labels, and week start derive from the locale via Intl',
      },
    ],
  },
}
