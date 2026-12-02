/**
 * What each slot looks like on the page, in both output formats.
 *
 * Slot ids are shared across archetypes (`page-header` is the same region on a dashboard and a
 * settings page), so a fragment is written once. The text is placeholder copy that says what
 * belongs there: the agent rewrites the words and keeps the structure. Both forms are checked
 * in tests: `.cv` by the `cascivo-html` checker, the view nodes by `@cascivo/render`.
 */

/** A ViewConfig component node (`@cascivo/render`), restated so this package needs no React. */
export interface ViewNode {
  component: string
  props?: Record<string, unknown>
  children?: ViewNode[] | string
}

export interface Fragment {
  /** Brief words that pull an optional slot in. */
  kw: readonly string[]
  /** `.cv` lines, two-space indents. */
  cv: readonly string[]
  /** The same region as ViewConfig nodes. */
  view: readonly ViewNode[]
}

const h = (level: number, children: string): ViewNode => ({
  component: 'Heading',
  props: { level },
  children,
})
const p = (children: string): ViewNode => ({ component: 'Text', children })
const btn = (children: string, variant = 'primary'): ViewNode => ({
  component: 'Button',
  props: { variant },
  children,
})
const row = (children: ViewNode[], props: Record<string, unknown> = {}): ViewNode => ({
  component: 'Flex',
  props: { direction: 'horizontal', gap: 3, ...props },
  children,
})
const list = (items: string[]): ViewNode => ({
  component: 'List',
  children: items.map((children) => ({ component: 'ListItem', children })),
})

export const FRAGMENTS: Readonly<Record<string, Fragment>> = {
  nav: {
    kw: ['nav', 'navigation', 'header', 'menu'],
    cv: ['header Product,/ | Pricing,/pricing | Docs,/docs'],
    view: [
      {
        component: 'Header',
        props: {
          links: [
            { label: 'Product', href: '/' },
            { label: 'Pricing', href: '/pricing' },
            { label: 'Docs', href: '/docs' },
          ],
        },
      },
    ],
  },
  hero: {
    kw: ['hero', 'headline'],
    cv: [
      'center',
      '  h1 "The outcome, in one line"',
      '  p "Who it is for and why it matters, in one sentence."',
      '  row gap=3',
      '    button "Primary action" primary',
      '    button "Secondary action" ghost',
    ],
    view: [
      {
        component: 'Center',
        children: [
          h(1, 'The outcome, in one line'),
          p('Who it is for and why it matters, in one sentence.'),
          row([btn('Primary action'), btn('Secondary action', 'ghost')]),
        ],
      },
    ],
  },
  features: {
    kw: ['feature', 'benefit'],
    cv: [
      'h2 "What it does"',
      'cols 2',
      '  card "First benefit"',
      '    p "A concrete result, not an adjective."',
      '  card "Second benefit"',
      '    p "Different in kind from the first."',
    ],
    view: [
      h(2, 'What it does'),
      {
        component: 'Columns',
        props: { count: 2 },
        children: [
          {
            component: 'Card',
            children: [h(3, 'First benefit'), p('A concrete result, not an adjective.')],
          },
          {
            component: 'Card',
            children: [h(3, 'Second benefit'), p('Different in kind from the first.')],
          },
        ],
      },
    ],
  },
  proof: {
    kw: ['testimonial', 'quote', 'review', 'customer', 'proof', 'social'],
    cv: ['blockquote "A real sentence from a named customer."'],
    view: [{ component: 'Blockquote', children: 'A real sentence from a named customer.' }],
  },
  faq: {
    kw: ['faq', 'question', 'answer'],
    cv: [
      'h2 "Questions"',
      'accordion',
      '  section "A question buyers ask?"',
      '    text "A direct answer."',
      '  section "Another real question?"',
      '    text "A direct answer."',
    ],
    view: [
      h(2, 'Questions'),
      h(3, 'A question buyers ask?'),
      p('A direct answer.'),
      h(3, 'Another real question?'),
      p('A direct answer.'),
    ],
  },
  cta: {
    kw: ['cta', 'signup', 'action'],
    cv: ['center', '  h2 "Repeat the offer"', '  button "Primary action" primary'],
    view: [{ component: 'Center', children: [h(2, 'Repeat the offer'), btn('Primary action')] }],
  },
  footer: {
    kw: ['footer'],
    cv: ['separator', 'row gap=4', '  link /privacy "Privacy"', '  link /terms "Terms"'],
    view: [
      { component: 'Separator' },
      row(
        [
          { component: 'Link', props: { href: '/privacy' }, children: 'Privacy' },
          { component: 'Link', props: { href: '/terms' }, children: 'Terms' },
        ],
        { gap: 4 },
      ),
    ],
  },
  plans: {
    kw: ['plan', 'tier', 'price'],
    cv: [
      'cols 3',
      '  card "Starter"',
      '    h3 "$0 / month"',
      '    p "Who this plan is for."',
      '    button "Choose Starter" secondary',
      '  card "Pro"',
      '    badge "Recommended" primary',
      '    h3 "$0 / month"',
      '    p "Who this plan is for."',
      '    button "Choose Pro" primary',
      '  card "Team"',
      '    h3 "$0 / month"',
      '    p "Who this plan is for."',
      '    button "Choose Team" secondary',
    ],
    view: [
      {
        component: 'Columns',
        props: { count: 3 },
        children: ['Starter', 'Pro', 'Team'].map((name) => ({
          component: 'Card',
          children: [
            h(2, name),
            ...(name === 'Pro'
              ? [{ component: 'Badge', props: { variant: 'primary' }, children: 'Recommended' }]
              : []),
            h(3, '$0 / month'),
            p('Who this plan is for.'),
            btn(`Choose ${name}`, name === 'Pro' ? 'primary' : 'secondary'),
          ],
        })),
      },
    ],
  },
  compare: {
    kw: ['compare', 'comparison', 'matrix', 'feature'],
    cv: ['table Feature,Starter,Pro,Team | Seats,1,5,Unlimited | Support,Email,Priority,Dedicated'],
    view: [
      {
        component: 'DataTable',
        props: {
          columns: ['feature', 'starter', 'pro', 'team'].map((key) => ({
            key,
            header: `${key.charAt(0).toUpperCase()}${key.slice(1)}`,
          })),
          rows: [
            { feature: 'Seats', starter: '1', pro: '5', team: 'Unlimited' },
            { feature: 'Support', starter: 'Email', pro: 'Priority', team: 'Dedicated' },
          ],
        },
      },
    ],
  },
  'page-header': {
    kw: [],
    cv: ['page-header "Page title" "One line on what this page is for."'],
    view: [
      {
        component: 'PageHeader',
        props: { title: 'Page title', description: 'One line on what this page is for.' },
      },
    ],
  },
  kpis: {
    kw: ['kpi', 'metric', 'stat'],
    cv: [
      'cols 3',
      '  stat "First metric" "0" "+0%"',
      '  stat "Second metric" "0" "+0%"',
      '  stat "Third metric" "0" "-0%"',
    ],
    view: [
      {
        component: 'Columns',
        props: { count: 3 },
        children: ['First', 'Second', 'Third'].map((n) => ({
          component: 'Stat',
          props: { label: `${n} metric`, value: '0', delta: n === 'Third' ? '-0%' : '+0%' },
        })),
      },
    ],
  },
  chart: {
    kw: ['chart', 'graph', 'trend', 'analytic', 'revenue', 'time', 'line', 'bar'],
    cv: ['card "Trend over time"', '  line 3 5 8 13 9 14'],
    view: [
      {
        component: 'Card',
        children: [
          h(2, 'Trend over time'),
          p('Chart region: add a LineChart from @cascivo/charts.'),
        ],
      },
    ],
  },
  table: {
    kw: ['table', 'list', 'record'],
    cv: [
      'card "Records"',
      '  table Name,Status,Updated | First,Active,Today | Second,Paused,Yesterday',
    ],
    view: [
      {
        component: 'DataTable',
        props: {
          columns: [
            { key: 'name', header: 'Name', sortable: true },
            { key: 'status', header: 'Status' },
            { key: 'updated', header: 'Updated' },
          ],
          rows: [
            { name: 'First', status: 'Active', updated: 'Today' },
            { name: 'Second', status: 'Paused', updated: 'Yesterday' },
          ],
        },
      },
    ],
  },
  toolbar: {
    kw: ['search', 'filter'],
    cv: ['row gap=3', '  search', '  button "New record" primary'],
    view: [row([{ component: 'Search', props: { label: 'Search records' } }, btn('New record')])],
  },
  crumbs: {
    kw: ['breadcrumb'],
    cv: ['breadcrumb Home,/ | Section,/section | Current'],
    view: [
      {
        component: 'Breadcrumb',
        props: {
          items: [
            { label: 'Home', href: '/' },
            { label: 'Section', href: '/section' },
            { label: 'Current' },
          ],
        },
      },
    ],
  },
  facts: {
    kw: [],
    cv: ['card "Details"', '  data-list Status,Active | Owner,Name | Created,Date'],
    view: [
      {
        component: 'Card',
        children: [h(2, 'Details'), list(['Status: Active', 'Owner: Name', 'Created: Date'])],
      },
    ],
  },
  sections: {
    kw: ['tab', 'section', 'overview'],
    cv: [
      'tabs',
      '  section "Overview"',
      '    text "What matters most about this record."',
      '  section "Related"',
      '    text "Linked records."',
    ],
    view: [
      {
        component: 'Card',
        children: [h(2, 'Overview'), p('What matters most about this record.')],
      },
      { component: 'Card', children: [h(2, 'Related'), p('Linked records.')] },
    ],
  },
  activity: {
    kw: ['activity', 'history', 'timeline', 'log', 'audit', 'event'],
    cv: ['h2 "Activity"', 'timeline Created,Date | Updated,Date'],
    view: [
      h(2, 'Activity'),
      {
        component: 'Timeline',
        props: {
          items: [
            { id: 'created', title: 'Created', description: 'Date' },
            { id: 'updated', title: 'Updated', description: 'Date' },
          ],
        },
      },
    ],
  },
  fields: {
    kw: ['field', 'input', 'form'],
    cv: [
      'card "Details"',
      '  input "Name"',
      '  input "Email" hint="Say why it is needed."',
      '  select label="Choice" First,first | Second,second',
    ],
    view: [
      {
        component: 'Card',
        children: [
          h(2, 'Details'),
          { component: 'Input', props: { label: 'Name' } },
          { component: 'Input', props: { label: 'Email', hint: 'Say why it is needed.' } },
          {
            component: 'Select',
            props: {
              label: 'Choice',
              options: [
                { value: 'first', label: 'First' },
                { value: 'second', label: 'Second' },
              ],
            },
          },
        ],
      },
    ],
  },
  actions: {
    kw: [],
    cv: ['row gap=3 justify=end', '  button "Cancel" ghost', '  button "Save" primary'],
    view: [row([btn('Cancel', 'ghost'), btn('Save')], { justify: 'end' })],
  },
  'auth-form': {
    kw: [],
    cv: [
      'center',
      '  card "Sign in"',
      '    input "Email"',
      '    input "Password"',
      '    button "Sign in" primary',
      '    link /forgot "Forgot password?"',
    ],
    view: [
      {
        component: 'Center',
        children: [
          {
            component: 'Card',
            children: [
              h(1, 'Sign in'),
              { component: 'Input', props: { label: 'Email' } },
              { component: 'Input', props: { label: 'Password' } },
              btn('Sign in'),
              { component: 'Link', props: { href: '/forgot' }, children: 'Forgot password?' },
            ],
          },
        ],
      },
    ],
  },
  progress: {
    kw: ['step', 'stepper', 'wizard', 'progress', 'multistep'],
    cv: ['steps activeStep=0 Account | Details | Done'],
    view: [
      {
        component: 'Steps',
        props: {
          items: [{ label: 'Account' }, { label: 'Details' }, { label: 'Done' }],
          activeStep: 0,
        },
      },
    ],
  },
  message: {
    kw: [],
    cv: [
      'center',
      '  empty-state "Say what happened" "Say what the user can do next."',
      '  button "Primary action" primary',
    ],
    view: [
      {
        component: 'Center',
        children: [
          {
            component: 'EmptyState',
            props: { title: 'Say what happened', description: 'Say what the user can do next.' },
          },
          btn('Primary action'),
        ],
      },
    ],
  },
  toc: {
    kw: ['toc', 'content', 'outline', 'docs', 'documentation', 'guide'],
    cv: ['toc Introduction,#introduction | Usage,#usage'],
    view: [list(['Introduction', 'Usage'])],
  },
  article: {
    kw: [],
    cv: [
      'center',
      '  h1 "Article title"',
      '  p "Lead: what the reader will know by the end."',
      '  h2 "Introduction"',
      '  p "Body text at a readable measure."',
      '  code-snippet "npm install example"',
      '  h2 "Usage"',
      '  p "Body text."',
    ],
    view: [
      {
        component: 'Center',
        props: { maxWidth: '65ch' },
        children: [
          h(1, 'Article title'),
          p('Lead: what the reader will know by the end.'),
          h(2, 'Introduction'),
          p('Body text at a readable measure.'),
          { component: 'Code', children: 'npm install example' },
          h(2, 'Usage'),
          p('Body text.'),
        ],
      },
    ],
  },
  summary: {
    kw: ['summary', 'cart', 'order', 'total', 'checkout', 'payment'],
    cv: ['card "Summary"', '  data-list Subtotal,$0 | Total,$0'],
    view: [{ component: 'Card', children: [h(2, 'Summary'), list(['Subtotal: $0', 'Total: $0'])] }],
  },
  error: {
    kw: ['error', 'validation', 'invalid'],
    cv: ['alert "Say what failed" destructive "Say how to fix it."'],
    view: [
      {
        component: 'Alert',
        props: { variant: 'destructive', title: 'Say what failed' },
        children: 'Say how to fix it.',
      },
    ],
  },
}
