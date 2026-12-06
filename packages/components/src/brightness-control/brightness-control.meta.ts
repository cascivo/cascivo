import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'BrightnessControl',
  description:
    'Slider that dims the interface in steps for night-vision use, driving data-dim on the document root',
  category: 'inputs',
  clientJs: 'required',
  contractTier: 'behaviour',
  anatomy: {
    // The range input is a composed <Slider>, which owns its own markup contract.
    root: { element: 'div', local: 'root' },
    parts: {},
  },
  states: [],
  variants: [],
  sizes: [],
  props: [
    {
      name: 'value',
      description: 'The controlled dim level in percent: 40, 55, 70, 85 or 100.',
      type: 'number',
      required: false,
    },
    {
      name: 'defaultValue',
      description: 'The initial level when uncontrolled.',
      type: 'number',
      required: false,
      default: '100',
    },
    {
      name: 'onValueChange',
      description: 'Called with the new level in percent.',
      type: '(value: number) => void',
      required: false,
    },
    {
      name: 'apply',
      description:
        'Writes the level to `data-dim` on `<html>`. Set false to drive the attribute yourself.',
      type: 'boolean',
      required: false,
      default: 'true',
    },
    {
      name: 'labels',
      description: 'Overrides the built-in strings (`label`, `valueText`).',
      type: 'BrightnessControlLabels',
      required: false,
    },
    {
      name: 'disabled',
      description: 'Disables the control.',
      type: 'boolean',
      required: false,
    },
  ],
  tokens: [],
  accessibility: {
    role: 'slider',
    wcag: '2.2-AA',
    keyboard: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'],
    apgPattern: 'slider',
    forcedColors: true,
  },
  examples: [
    { title: 'Basic', code: '<BrightnessControl />' },
    {
      title: 'Persisted',
      code: '<BrightnessControl defaultValue={70} onValueChange={(v) => localStorage.setItem("dim", String(v))} />',
    },
  ],
  dependencies: ['@cascivo/core', '@cascivo/i18n'],
  registryDependencies: ['slider'],
  tags: ['night', 'dim', 'brightness', 'theme'],
  intent: {
    whenToUse: [
      'Dark control rooms or bridges where operators need to lower overall luminance',
      'Paired with the night theme, whose tokens scale with the dim level',
    ],
    whenNotToUse: [
      'Choosing between light and dark themes: use a theme switcher',
      'Any other numeric range: use Slider',
    ],
    antiPatterns: [
      {
        bad: '<Slider label="Brightness" onChange={() => (document.body.style.filter = "brightness(.5)")} />',
        good: '<BrightnessControl />',
        why: 'A page-wide CSS filter also dims alerts and lowers text contrast below AA; the dim level scales surface tokens and keeps ink legible',
      },
    ],
    related: [
      { name: 'Slider', relationship: 'pairs-with', reason: 'Renders a native range input' },
    ],
    a11yRationale:
      'A native range input gives the slider role and keyboard support; aria-valuetext announces the level in percent.',
    flexibility: [
      {
        area: 'steps',
        level: 'strict',
        note: 'Steps match the [data-dim] values in the night theme',
      },
    ],
  },
}
