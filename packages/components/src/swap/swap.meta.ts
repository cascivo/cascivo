import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Swap',
  description: 'Animated toggle between two icon/content states with rotate or flip transition',
  category: 'inputs',
  // The component is a toggle: with JS off the button renders but cannot swap, so the
  // 'off' child is all you ever see. Interactivity is the feature, not a polish layer.
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    root: {
      element: 'button',
      local: 'swap',
      role: 'switch',
      data: { 'data-checked': 'boolean', 'data-mode': ['rotate', 'flip'] },
      aria: ['aria-checked', 'aria-label'],
      children: ['on', 'off'],
    },
    parts: {
      on: { element: 'span', aria: ['aria-hidden'], children: ['$slot'] },
      off: { element: 'span', aria: ['aria-hidden'], children: ['$slot'] },
    },
  },
  states: ['unchecked', 'checked'],
  variants: ['rotate', 'flip'],
  sizes: [],
  props: [
    {
      name: 'label',
      nameVisibility: 'invisible',
      description:
        'Alias of `ariaLabel` — the same invisible accessible name under the other spelling. Neither is deprecated.',
      type: 'string',
      required: false,
    },
    {
      name: 'ariaLabel',
      nameVisibility: 'invisible',
      type: 'string',
      required: false,
      description:
        'Invisible accessible name. The catalog convention; `aria-label` is accepted as an alias for the DOM spelling.',
    },
    {
      name: 'on',
      description: 'Content shown in the active (on) state.',
      type: 'React.ReactNode',
      required: true,
    },
    {
      name: 'off',
      description: 'Content shown in the inactive (off) state.',
      type: 'React.ReactNode',
      required: true,
    },
    {
      name: 'checked',
      description: 'Whether the control is checked (controlled).',
      type: 'boolean',
      required: false,
    },
    {
      name: 'defaultChecked',
      description: 'Whether the control is checked on first render (uncontrolled).',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'onValueChange',
      description: 'Called with the new checked state when the swap is toggled.',
      type: '(checked: boolean) => void',
      required: false,
    },
    {
      name: 'mode',
      description: "Transition between states ('rotate' | 'flip').",
      type: "'rotate' | 'flip'",
      required: false,
      default: 'rotate',
    },
    {
      name: 'aria-label',
      description: 'Accessible label used when no visible label is present.',
      type: 'string',
      required: false,
    },
    {
      name: 'className',
      description: 'Additional CSS class names merged onto the root element.',
      type: 'string',
      required: false,
    },
  ],
  tokens: [
    '--cascivo-ring-width',
    '--cascivo-ring-color',
    '--cascivo-radius-control',
    '--cascivo-ease-out',
  ],
  accessibility: {
    role: 'switch',
    wcag: '2.2-AA',
    keyboard: ['Space', 'Enter'],
  },
  examples: [
    {
      title: 'Theme toggle (rotate)',
      code: '<Swap on={<SunIcon />} off={<MoonIcon />} mode="rotate" aria-label="Toggle theme" />',
      description: 'Sun/moon icon that rotates between two states',
    },
    {
      title: 'Flip mode',
      code: '<Swap on={<HeartFilledIcon />} off={<HeartIcon />} mode="flip" aria-label="Favorite" />',
      description: 'Heart icon that flips to filled on activation',
    },
  ],
  dependencies: ['@cascivo/core'],
  tags: ['toggle', 'icon', 'animate', 'switch', 'flip', 'rotate'],
  intent: {
    whenToUse: [
      'Theme toggles where an icon animates between two states (sun/moon)',
      'Favorite or bookmark toggles that flip between outlined and filled icons',
      'Any scenario where exactly two icons swap places with a transition',
    ],
    whenNotToUse: [
      'Form toggles with a visible label — use Toggle',
      'Checkbox-style inputs that are part of a submitted form — use Checkbox',
      'When a text label must always be visible alongside the control',
    ],
    antiPatterns: [
      {
        bad: '<Swap on="Enable" off="Disable" /> (text content)',
        good: '<Toggle label="Enable notifications" />',
        why: 'Swap is designed for icon transitions; for labeled on/off controls use Toggle',
      },
    ],
    related: [
      {
        name: 'Toggle',
        relationship: 'alternative',
        reason: 'Use when a visible text label is required alongside the switch control',
      },
      {
        name: 'Checkbox',
        relationship: 'alternative',
        reason: 'Use for form selections that are submitted rather than applied immediately',
      },
    ],
    a11yRationale:
      'Renders a <button role="switch"> with aria-checked reflecting state. Both on/off slots are aria-hidden so screen readers announce the button state, not the icon content.',
    flexibility: [
      {
        area: 'content',
        level: 'flexible',
        note: 'on/off slots accept any ReactNode — icons, text, images',
      },
      {
        area: 'animation mode',
        level: 'flexible',
        note: 'rotate (default) or flip — choose based on the visual metaphor of the icons',
      },
    ],
  },
}
