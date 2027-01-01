import type { ComponentMeta } from '@cascivo/core'

export const meta: ComponentMeta = {
  name: 'Prose',
  description: 'Wrapper that styles raw descendant HTML — headings, lists, code, quotes, tables',
  category: 'display',
  clientJs: 'none',
  contractTier: 'static',
  anatomy: {
    root: { element: 'div', children: ['$slot'], emit: 'auto' },
  },
  states: [],
  variants: [],
  sizes: [],
  props: [
    {
      name: 'children',
      description: 'Authored flow content (headings, paragraphs, lists, code, tables) to style.',
      type: 'React.ReactNode',
      required: false,
    },
    {
      name: 'dangerouslySetInnerHTML',
      description: 'Rendered HTML you do not control (CMS, markdown pipelines). Sanitize first.',
      type: '{ __html: string }',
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
    '--cascivo-color-accent-text',
    '--cascivo-color-accent-text-hover',
    '--cascivo-font-sans',
    '--cascivo-font-mono',
    '--cascivo-font-math',
    '--cascivo-font-semibold',
    '--cascivo-leading-tight',
    '--cascivo-leading-relaxed',
    '--cascivo-tracking-tight',
    '--cascivo-color-text',
    '--cascivo-color-text-subtle',
    '--cascivo-color-surface',
    '--cascivo-color-border',
    '--cascivo-color-border-strong',
    '--cascivo-radius-indicator',
    '--cascivo-radius-surface',
  ],
  accessibility: {
    role: 'generic',
    wcag: '2.2-AA',
    keyboard: [],
  },
  examples: [
    {
      title: 'Authored content',
      code: '<Prose><h2>Install</h2><p>Run <code>npx cascivo init</code>.</p></Prose>',
    },
    {
      title: 'Rendered markdown',
      code: '<Prose dangerouslySetInnerHTML={{ __html: html }} />',
      description: 'The use case: HTML you do not control (CMS, markdown pipelines)',
    },
  ],
  dependencies: ['@cascivo/core'],
  tags: ['typography', 'prose', 'content', 'markdown', 'article'],
  intent: {
    whenToUse: [
      'Styling long-form authored content (articles, docs, CMS output)',
      'Applying readable typography to raw HTML you do not control (markdown pipelines)',
      'Getting consistent spacing for headings, lists, code, and quotes in one wrapper',
    ],
    whenNotToUse: [
      'Single typographic elements in app UI — use Heading, Text, or List directly',
      'Interactive component layouts — Prose only styles flow content',
    ],
    antiPatterns: [
      {
        bad: 'Wrapping app UI (buttons, forms) in <Prose> for spacing',
        good: 'Use layout primitives; reserve Prose for authored document content',
        why: 'Prose restyles all descendant HTML, which clobbers component styling and intent',
      },
    ],
    related: [
      {
        name: 'Heading',
        relationship: 'alternative',
        reason: 'Use Heading/Text directly in app UI; Prose handles authored content',
      },
    ],
    a11yRationale:
      'Adds no roles of its own — it styles descendant native elements, so the document semantics of the underlying HTML (headings, lists, code) are preserved for assistive tech',
    content: {
      // Children are the page's authored prose, not chrome this component owns —
      // so `audit --ai`'s raw-string rule must not flag every sentence.
      contentPrimitive: true,
      tone: 'Long-form editorial; the wrapper does not constrain voice',
      notes: 'Source HTML should be sanitized before dangerouslySetInnerHTML',
    },
    flexibility: [
      {
        area: 'source HTML',
        level: 'flexible',
        note: 'Accepts authored children or rendered markup',
      },
      {
        area: 'token names',
        level: 'strict',
        note: 'All typography and surface styling resolves to --cascivo-* tokens',
      },
    ],
  },
}
