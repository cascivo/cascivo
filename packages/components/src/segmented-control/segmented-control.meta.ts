import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'SegmentedControl',
  description: 'Mutually exclusive toggle group',
  category: 'inputs',
  // Mutually exclusive selection through JS-only buttons — nothing can be selected without
  // JS.
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'div',
      local: 'wrapper',
      role: 'group',
      data: { 'data-size': ['sm', 'md', 'lg'], 'data-disabled': 'boolean' },
      aria: ['aria-label'],
      children: ['segment'],
    },
    parts: {
      segment: {
        element: 'button',
        role: 'radio',
        data: { 'data-selected': 'boolean', 'data-size': ['sm', 'md', 'lg'] },
        aria: ['aria-checked'],
        children: ['$text'],
      },
    },
  },
  states: ['idle', 'selected', 'disabled'],
  variants: [],
  sizes: ['sm', 'md', 'lg'],
  props: [
    {
      name: 'options',
      description: 'The selectable options.',
      type: 'SegmentedControlOption[]',
      required: true,
    },
    { name: 'value', description: 'The controlled value.', type: 'string', required: false },
    {
      name: 'defaultValue',
      description: 'Initial value when uncontrolled (no `value`). Read once, at mount.',
      type: 'string',
      required: false,
    },
    {
      name: 'onValueChange',
      description: 'Called with the new value when it changes.',
      type: '(v: string) => void',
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
      name: 'disabled',
      description: 'When true, disables the control and removes it from the tab order.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'ariaLabel',
      nameVisibility: 'invisible',
      description:
        'Accessible name for the group. Invisible — it names the role="group" and renders nothing. The raw DOM `aria-label` still wins over this.',
      type: 'string',
      required: false,
    },
    {
      name: 'label',
      nameVisibility: 'invisible',
      description:
        'Alias of `ariaLabel` — same invisible accessible name, the other spelling. Not rendered.',
      type: 'string',
      required: false,
    },
  ],
  tokens: [
    '--cascivo-color-bg-subtle',
    '--cascivo-color-border',
    '--cascivo-color-surface',
    '--cascivo-color-text',
    '--cascivo-radius-md',
    '--cascivo-radius-sm',
    '--cascivo-shadow-sm',
  ],
  accessibility: {
    role: 'group',
    wcag: '2.2-AA',
    keyboard: ['ArrowLeft', 'ArrowRight'],
  },
  examples: [
    {
      title: 'Basic',
      code: `<SegmentedControl options={[{label:'Day',value:'day'},{label:'Week',value:'week'},{label:'Month',value:'month'}]} value="day" onValueChange={() => {}} />`,
    },
  ],
  dependencies: ['@cascivo/core'],
  tags: ['form', 'toggle', 'group', 'segmented', 'input'],
  intent: {
    whenToUse: [
      'A compact inline single choice among a few mutually exclusive options (2–5) such as view modes or time ranges',
      'Switching between alternatives where all options should stay visible in a tight horizontal space',
    ],
    whenNotToUse: [
      'Switching between full panels of page content — use Tabs',
      'A single binary on/off state — use Toggle',
      'More options than comfortably fit inline, or options needing descriptions — use Select or RadioCard',
    ],
    antiPatterns: [
      {
        bad: 'Two <Button> elements toggling which is "active" via app state',
        good: '<SegmentedControl options={[{label:"Day",value:"day"},{label:"Week",value:"week"}]} value={range} onValueChange={setRange} />',
        why: 'A pair of buttons does not convey exclusive selection; SegmentedControl uses radio semantics with aria-checked and arrow-key navigation so the single-choice state is announced',
      },
    ],
    related: [
      {
        name: 'Toggle',
        relationship: 'alternative',
        reason: 'Use for a single binary on/off state, not a multi-option choice',
      },
      {
        name: 'Radio',
        relationship: 'alternative',
        reason: 'Use for a vertical or longer single-choice list with plain labels',
      },
      {
        name: 'Select',
        relationship: 'alternative',
        reason: 'Use when there are too many options to show inline',
      },
    ],
    a11yRationale:
      'Wraps role="radio" buttons in a role="group" with aria-checked marking the selected segment, and ArrowLeft/ArrowRight move selection across enabled segments (skipping disabled ones) so keyboard users get standard single-choice navigation.',
    flexibility: [
      {
        area: 'token names',
        level: 'strict',
        note: 'Segment styling must resolve to the listed --cascivo-* tokens',
      },
      {
        area: 'option labels',
        level: 'flexible',
        note: 'option label and value are free, and individual options may be disabled',
      },
    ],
  },
}
