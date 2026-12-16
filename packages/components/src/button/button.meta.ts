import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Button',
  description: 'Triggers an action or event',
  category: 'inputs',
  clientJs: 'none',
  contractTier: 'static',
  anatomy: {
    root: {
      // `asChild` puts the root classes on the caller's element (usually `<a href>`).
      element: ['button', 'a'],
      data: {
        'data-variant': ['primary', 'secondary', 'ghost', 'destructive', 'accent', 'glass'],
        'data-size': ['sm', 'md', 'lg'],
        'data-state': ['idle', 'loading'],
      },
      aria: ['aria-busy'],
      children: ['@spinner', 'label'],
      emit: 'auto',
    },
    parts: {
      // Absent with `asChild`: the caller's element is the whole button.
      label: { element: 'span', children: ['$slot'], when: '!asChild' },
    },
  },
  states: ['idle', 'loading'],
  variants: ['primary', 'secondary', 'ghost', 'destructive', 'accent', 'glass'],
  sizes: ['sm', 'md', 'lg'],
  props: [
    {
      name: 'variant',
      description:
        '`primary` for the main action, `secondary` for a supporting one, `ghost` for a borderless action in dense UI, `destructive` for anything that deletes. `accent` is the one "act" spark of a region (compose, send): it fills with `--cascivo-color-spark`, the lime in graphite and the accent elsewhere. `glass` is a translucent floating pill for chrome over content (toolbars, search).',
      type: "'primary' | 'secondary' | 'ghost' | 'destructive' | 'accent' | 'glass'",
      required: false,
      default: 'primary',
    },
    {
      name: 'size',
      description: "Visual size of the component (e.g. 'sm', 'md', 'lg').",
      type: "'sm' | 'md' | 'lg'",
      required: false,
      default: 'md',
    },
    {
      name: 'loading',
      description: 'When true, shows a loading state.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'disabled',
      description: 'When true, disables the control and removes it from the tab order.',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'asChild',
      description:
        'When true, renders the child element as the root via Slot, merging props (polymorphic rendering).',
      type: 'boolean',
      required: false,
      default: 'false',
    },
    {
      name: 'onClick',
      description: 'Called when the element is clicked.',
      type: 'React.MouseEventHandler<HTMLButtonElement>',
      required: false,
    },
    {
      name: 'children',
      type: 'ReactNode',
      required: false,
      description: 'Button label',
    },
  ],
  tokens: [
    // Per-variant background knobs. Re-point one of these to restyle a button family
    // without moving the semantic tier under every other component that reads it.
    // NOTE: `color` is NOT paired to these — a background light enough to need dark text
    // fails contrast until you also set the semantic `--cascivo-color-*-fg`.
    '--cascivo-button-primary-bg',
    '--cascivo-button-primary-bg-hover',
    '--cascivo-button-primary-bg-active',
    '--cascivo-button-secondary-bg',
    '--cascivo-button-secondary-bg-hover',
    '--cascivo-button-ghost-bg',
    '--cascivo-button-ghost-bg-hover',
    '--cascivo-button-destructive-bg',
    '--cascivo-button-destructive-bg-hover',
    '--cascivo-button-accent-bg',
    '--cascivo-button-radius',
    '--cascivo-color-accent',
    '--cascivo-color-accent-hover',
    '--cascivo-color-accent-active',
    '--cascivo-color-text-on-accent',
    '--cascivo-color-destructive',
    '--cascivo-radius-button',
    '--cascivo-focus-ring',
    '--cascivo-disabled-opacity',
    '--cascivo-text-ui',
    '--cascivo-text-body',
  ],
  accessibility: {
    role: 'button',
    wcag: '2.2-AA',
    keyboard: ['Enter', 'Space'],
    apgPattern: 'button',
    reducedMotion: true,
    forcedColors: true,
  },
  examples: [
    { title: 'Primary', code: '<Button>Click me</Button>' },
    { title: 'Loading', code: '<Button loading>Saving…</Button>' },
    { title: 'Destructive', code: '<Button variant="destructive">Delete</Button>' },
    {
      title: 'Accent',
      code: '<Button variant="accent">Compose</Button>',
      description: 'The one "act" control of a region; lime with ink text in the graphite theme.',
    },
    {
      title: 'Glass',
      code: '<Button variant="glass">Search mail</Button>',
      description: 'A translucent pill for chrome that floats over scrolling content.',
    },
    {
      title: 'As link',
      code: '<Button asChild><a href="/pricing">View pricing</a></Button>',
      description: 'Render button styling on a real anchor (keeps middle-click / open-in-new-tab).',
    },
  ],
  dependencies: ['@cascivo/core'],
  registryDependencies: ['spinner'],
  tags: ['action', 'form', 'interactive'],
  intent: {
    whenToUse: [
      'Triggering an action or navigation the user initiates by click/press',
      'Submitting a form or confirming a decision',
    ],
    whenNotToUse: [
      'Navigation between pages where a real link is semantically correct — use an anchor',
      'Toggling a binary setting — use Toggle; persistent selection — use Checkbox/Radio',
    ],
    antiPatterns: [
      {
        bad: '<Button onClick={() => navigate("/x")}>Home</Button>',
        good: '<a href="/x">Home</a>',
        why: 'Buttons are for actions, links for navigation — assistive tech and the browser treat them differently',
      },
    ],
    related: [
      {
        name: 'Toggle',
        relationship: 'alternative',
        reason: 'Use for binary on/off state, not one-shot actions',
      },
      { name: 'Dropdown', relationship: 'pairs-with', reason: 'A button often triggers a menu' },
    ],
    a11yRationale:
      'Renders a native <button> so Enter/Space activation, focus, and role come from the platform; loading state uses aria-busy rather than removing the element so focus is preserved',
    content: {
      tone: 'Imperative verb-first label',
      notes: 'Sentence case, ≤3 words; avoid "Click here"',
    },
    flexibility: [
      {
        area: 'token names',
        level: 'strict',
        note: 'Visual props must resolve to --cascivo-button-* / semantic tokens',
      },
      { area: 'label copy', level: 'flexible', note: 'Free, within tone guidance' },
    ],
  },
}
