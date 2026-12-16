import { computed, signal } from '@cascivo/core'
import { persistedSignal } from '@cascivo/storage'

export type View = 'inbox' | 'starred' | 'sent' | 'drafts' | 'archive'
export type Scheme = 'graphite' | 'graphite-dark'

export interface Message {
  id: number
  from: string
  email: string
  subject: string
  snippet: string
  body: string[]
  time: string
  unread: boolean
  starred: boolean
  labels: string[]
  view: Exclude<View, 'starred'>
}

export const VIEWS: { id: View; label: string }[] = [
  { id: 'inbox', label: 'Inbox' },
  { id: 'starred', label: 'Starred' },
  { id: 'sent', label: 'Sent' },
  { id: 'drafts', label: 'Drafts' },
  { id: 'archive', label: 'Archive' },
]

export const LABELS = ['Design', 'Travel', 'Finance'] as const

const SEED: Message[] = [
  {
    id: 1,
    from: 'Mira Santos',
    email: 'mira@studio.example',
    subject: 'Graphite review, round two',
    snippet: 'Pulled the lime back to the dot and the send button. Everything else is ink.',
    body: [
      'Pulled the lime back to the dot and the send button. Everything else is ink now, and the list finally breathes.',
      'Two open questions: do we keep the edge ring on the dot in light mode, and does the reader card need a lift at all on dark?',
      'Mockups are in the shared folder. Ping me when you have looked.',
    ],
    time: '09:41',
    unread: true,
    starred: true,
    labels: ['Design'],
    view: 'inbox',
  },
  {
    id: 2,
    from: 'Northwind Air',
    email: 'trips@northwind.example',
    subject: 'Your boarding pass for Lisbon',
    snippet: 'Gate B14 opens at 07:10. Seat 14A, window. Have a good flight.',
    body: [
      'Gate B14 opens at 07:10. Seat 14A, window.',
      'Bags must be checked 40 minutes before departure. Have a good flight.',
    ],
    time: '08:02',
    unread: true,
    starred: false,
    labels: ['Travel'],
    view: 'inbox',
  },
  {
    id: 3,
    from: 'Jonas Weber',
    email: 'jonas@weber.example',
    subject: 'Lunch on Thursday?',
    snippet: 'The new place on Kastanienallee does a very good dal. 12:30 works for me.',
    body: [
      'The new place on Kastanienallee does a very good dal. 12:30 works for me.',
      'Bring the sketches if you have them.',
    ],
    time: 'Tue',
    unread: false,
    starred: false,
    labels: [],
    view: 'inbox',
  },
  {
    id: 4,
    from: 'Ledger',
    email: 'billing@ledger.example',
    subject: 'Invoice 2026-114 is ready',
    snippet: 'Your December invoice is attached. Payment is due on the 31st.',
    body: ['Your December invoice is attached. Payment is due on the 31st.'],
    time: 'Mon',
    unread: false,
    starred: false,
    labels: ['Finance'],
    view: 'inbox',
  },
  {
    id: 5,
    from: 'Ana Lima',
    email: 'ana@lima.example',
    subject: 'Photos from the coast',
    snippet: 'Finally sorted them. The one with the fog over the cliffs is my favourite.',
    body: [
      'Finally sorted them. The one with the fog over the cliffs is my favourite.',
      'Tell me which ones you want printed.',
    ],
    time: 'Dec 12',
    unread: false,
    starred: true,
    labels: [],
    view: 'inbox',
  },
  {
    id: 6,
    from: 'You',
    email: 'me@mail.example',
    subject: 'Re: Graphite review',
    snippet: 'Looks great. Keep the ring; drop the lift on dark and use the edge instead.',
    body: ['Looks great. Keep the ring; drop the lift on dark and use the edge instead.'],
    time: 'Dec 11',
    unread: false,
    starred: false,
    labels: ['Design'],
    view: 'sent',
  },
]

/** The visitor's OS scheme, used only when nothing is stored yet. */
function osScheme(): Scheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'graphite'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'graphite-dark' : 'graphite'
}

/** The light/dark half, remembered per visitor (keys are prefixed: demos share one origin). */
export const scheme = persistedSignal<Scheme>('mail.scheme', osScheme())

/** `?theme=graphite-dark` (the landing's link) wins over the stored choice. */
export function applySchemeFromUrl(search: string): void {
  const asked = new URLSearchParams(search).get('theme')
  if (asked === 'graphite' || asked === 'graphite-dark') scheme.value = asked
}

export function toggleScheme(): void {
  scheme.value = scheme.value === 'graphite' ? 'graphite-dark' : 'graphite'
}

export const messages = signal<Message[]>(SEED)
export const view = signal<View>('inbox')
export const selectedId = signal<number | null>(1)
export const composeOpen = signal(false)
export const paletteOpen = signal(false)
export const draft = signal({ to: '', subject: '', body: '' })

export const visible = computed(() =>
  messages.value.filter((m) => (view.value === 'starred' ? m.starred : m.view === view.value)),
)
export const selected = computed(() => visible.value.find((m) => m.id === selectedId.value) ?? null)
export const unreadCount = computed(
  () => messages.value.filter((m) => m.view === 'inbox' && m.unread).length,
)

function update(id: number, patch: Partial<Message>): void {
  messages.value = messages.value.map((m) => (m.id === id ? { ...m, ...patch } : m))
}

export function setView(next: View): void {
  view.value = next
  selectedId.value = visible.value[0]?.id ?? null
}

/** Opening a message reads it: the unread dot goes, and the sender drops to the read weight. */
export function open(id: number): void {
  selectedId.value = id
  update(id, { unread: false })
}

/** J / K: step through the visible list, opening as it goes. */
export function step(delta: 1 | -1): void {
  const list = visible.value
  const at = list.findIndex((m) => m.id === selectedId.value)
  const next = list[Math.min(list.length - 1, Math.max(0, at + delta))]
  if (next) open(next.id)
}

export function toggleStar(id: number): void {
  const m = messages.value.find((x) => x.id === id)
  if (m) update(id, { starred: !m.starred })
}

export function archive(id: number): void {
  update(id, { view: 'archive', unread: false })
  if (selectedId.value === id) selectedId.value = visible.value[0]?.id ?? null
}

export function startCompose(replyTo?: Message): void {
  draft.value = replyTo
    ? { to: replyTo.email, subject: `Re: ${replyTo.subject}`, body: '' }
    : { to: '', subject: '', body: '' }
  composeOpen.value = true
}

/** Sends the draft into Sent. Returns the error to show, or null once it went out. */
export function send(): string | null {
  const { to, subject, body } = draft.value
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to.trim())) return 'Enter an email address.'
  const id = Math.max(0, ...messages.value.map((m) => m.id)) + 1
  messages.value = [
    {
      id,
      from: 'You',
      email: 'me@mail.example',
      subject: subject.trim() || '(no subject)',
      snippet: body.trim().slice(0, 90),
      body: body.trim() ? body.trim().split(/\n{2,}/) : [],
      time: 'Now',
      unread: false,
      starred: false,
      labels: [],
      view: 'sent',
    },
    ...messages.value,
  ]
  composeOpen.value = false
  return null
}

export function resetStore(): void {
  scheme.value = 'graphite'
  messages.value = SEED
  view.value = 'inbox'
  selectedId.value = 1
  composeOpen.value = false
  paletteOpen.value = false
  draft.value = { to: '', subject: '', body: '' }
}
