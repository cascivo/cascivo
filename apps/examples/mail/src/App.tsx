import { useSignalEffect, useSignals, useSignalState } from '@cascivo/core'
import { Edit, Folder, Inbox, Moon, Plus, Search, Star, Sun, Trash } from '@cascivo/icons'
import {
  Avatar,
  Button,
  Card,
  CommandMenu,
  IconButton,
  Input,
  Kbd,
  Modal,
  Status,
  Tag,
  Textarea,
  ToastProvider,
  useToast,
  VisuallyHidden,
} from '@cascivo/react'
import type { ReactNode } from 'react'
import {
  archive,
  composeOpen,
  draft,
  LABELS,
  messages,
  open,
  paletteOpen,
  scheme,
  selected,
  selectedId,
  send,
  setView,
  startCompose,
  step,
  toggleScheme,
  toggleStar,
  unreadCount,
  view,
  VIEWS,
  visible,
} from './store'
import type { Message, Scheme, View } from './store'

const VIEW_ICONS: Record<View, ReactNode> = {
  inbox: <Inbox />,
  starred: <Star />,
  sent: <Folder />,
  drafts: <Edit />,
  archive: <Trash />,
}

function Sidebar({ scheme, onScheme }: { scheme: Scheme; onScheme: () => void }) {
  useSignals()
  const counts = messages.value
  return (
    <aside className="gm-pane" aria-label="Mailboxes">
      <div className="gm-pane-head">
        <span className="gm-brand">Mail</span>
        <IconButton
          variant="glass"
          size="sm"
          label={scheme === 'graphite' ? 'Switch to dark' : 'Switch to light'}
          icon={scheme === 'graphite' ? <Moon /> : <Sun />}
          onClick={onScheme}
        />
      </div>
      {/* The one lime control of the pane. */}
      <Button variant="accent" className="gm-compose" onClick={() => startCompose()}>
        <Plus />
        Compose
      </Button>
      <nav aria-label="Views">
        <ul className="gm-nav">
          {VIEWS.map((v) => {
            const active = view.value === v.id
            return (
              <li key={v.id}>
                {/* Active nav is a neutral ink pill (primary is ink in graphite), never lime. */}
                <Button
                  variant={active ? 'primary' : 'ghost'}
                  className="gm-nav-item"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setView(v.id)}
                >
                  {VIEW_ICONS[v.id]}
                  <span className="gm-nav-label">{v.label}</span>
                  {v.id === 'inbox' && unreadCount.value > 0 ? (
                    <span className="gm-nav-count">
                      <Status status="new">
                        <VisuallyHidden>unread:</VisuallyHidden>
                      </Status>
                      {unreadCount.value}
                    </span>
                  ) : null}
                </Button>
              </li>
            )
          })}
        </ul>
      </nav>
      <section aria-label="Labels" className="gm-labels">
        <h2 className="gm-pane-title">Labels</h2>
        <ul className="gm-nav">
          {LABELS.map((label) => (
            <li key={label} className="gm-label-row">
              <span>{label}</span>
              <span className="gm-nav-count">
                {counts.filter((m) => m.labels.includes(label)).length}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}

function Row({ m }: { m: Message }) {
  useSignals()
  const current = selectedId.value === m.id
  return (
    <li
      className="gm-row"
      data-unread={m.unread ? '' : undefined}
      data-current={current ? '' : undefined}
    >
      <button
        type="button"
        className="gm-row-main"
        aria-current={current ? 'true' : undefined}
        onClick={() => open(m.id)}
      >
        <Avatar name={m.from} size="md" />
        <span className="gm-row-text">
          <span className="gm-row-top">
            <span className="gm-row-from">
              {m.unread ? (
                <Status status="new">
                  <VisuallyHidden>Unread</VisuallyHidden>
                </Status>
              ) : null}
              {m.from}
            </span>
            <time className="gm-time">{m.time}</time>
          </span>
          <span className="gm-row-subject">{m.subject}</span>
          <span className="gm-row-snippet">{m.snippet}</span>
          {m.labels.length > 0 ? (
            <span className="gm-row-chips">
              {m.labels.map((l) => (
                <Tag key={l} size="sm">
                  {l}
                </Tag>
              ))}
            </span>
          ) : null}
        </span>
      </button>
      {/* Hover action pill (desktop); always reachable by keyboard via focus-within. */}
      <span className="gm-row-actions">
        <IconButton
          size="sm"
          variant="glass"
          label={m.starred ? `Unstar ${m.subject}` : `Star ${m.subject}`}
          icon={<Star />}
          onClick={() => toggleStar(m.id)}
        />
        <IconButton
          size="sm"
          variant="glass"
          label={`Archive ${m.subject}`}
          icon={<Trash />}
          onClick={() => archive(m.id)}
        />
      </span>
    </li>
  )
}

function List() {
  useSignals()
  const title = VIEWS.find((v) => v.id === view.value)?.label ?? 'Inbox'
  return (
    <section className="gm-list" aria-labelledby="gm-list-title">
      <header className="gm-list-head">
        <h1 id="gm-list-title" className="gm-display">
          {title}
        </h1>
        <Button
          variant="glass"
          className="gm-search"
          onClick={() => {
            paletteOpen.value = true
          }}
        >
          <Search />
          <span className="gm-search-label">Search mail</span>
          <Kbd size="sm">⌘K</Kbd>
        </Button>
      </header>
      {visible.value.length === 0 ? (
        <p className="gm-empty">Nothing here.</p>
      ) : (
        <ul className="gm-rows">
          {visible.value.map((m) => (
            <Row key={m.id} m={m} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Reader() {
  useSignals()
  const m = selected.value
  if (!m) {
    return (
      <section className="gm-reader" aria-label="Message">
        <p className="gm-empty">Select a message to read it.</p>
      </section>
    )
  }
  return (
    <section className="gm-reader" aria-label="Message">
      <Card className="gm-card" padding="lg">
        <h2 className="gm-title">{m.subject}</h2>
        <div className="gm-sender">
          <Avatar name={m.from} size="md" />
          <span className="gm-sender-text">
            <span className="gm-sender-name">{m.from}</span>
            <span className="gm-meta">{m.email}</span>
          </span>
          <time className="gm-time">{m.time}</time>
        </div>
        <div className="gm-body">
          {m.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className="gm-actions">
          <Button variant="accent" onClick={() => startCompose(m)}>
            Reply
          </Button>
          <Button variant="secondary" onClick={() => toggleStar(m.id)}>
            {m.starred ? 'Unstar' : 'Star'}
          </Button>
          <Button variant="ghost" onClick={() => archive(m.id)}>
            Archive
          </Button>
        </div>
      </Card>
    </section>
  )
}

function Compose() {
  useSignals()
  const { toast } = useToast()
  const [error, setError] = useSignalState<string | null>(null)
  const d = draft.value
  const submit = () => {
    const problem = send()
    setError(problem)
    if (problem === null) toast({ title: 'Message sent' })
  }
  return (
    <Modal
      open={composeOpen.value}
      onOpenChange={(next) => {
        composeOpen.value = next
      }}
      title="New message"
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => {
              composeOpen.value = false
            }}
          >
            Discard
          </Button>
          <Button variant="accent" onClick={submit}>
            Send
          </Button>
        </>
      }
    >
      <div className="gm-compose-form">
        <Input
          label="To"
          type="email"
          value={d.to}
          {...(error.value ? { error: error.value } : {})}
          onChange={(e) => {
            setError(null)
            draft.value = { ...draft.value, to: e.currentTarget.value }
          }}
        />
        <Input
          label="Subject"
          value={d.subject}
          onChange={(e) => {
            draft.value = { ...draft.value, subject: e.currentTarget.value }
          }}
        />
        <Textarea
          label="Message"
          rows={8}
          value={d.body}
          onChange={(e) => {
            draft.value = { ...draft.value, body: e.currentTarget.value }
          }}
        />
      </div>
    </Modal>
  )
}

function Palette({ onScheme }: { onScheme: () => void }) {
  useSignals()
  return (
    <CommandMenu
      open={paletteOpen.value}
      onOpenChange={(next) => {
        paletteOpen.value = next
      }}
      placeholder="Search mail or run a command"
      groups={[
        {
          heading: 'Actions',
          items: [
            { id: 'compose', label: 'Compose', shortcut: ['C'], onSelect: () => startCompose() },
            { id: 'scheme', label: 'Toggle light / dark', onSelect: onScheme },
          ],
        },
        {
          heading: 'Go to',
          items: VIEWS.map((v) => ({
            id: `view-${v.id}`,
            label: v.label,
            onSelect: () => setView(v.id),
          })),
        },
        {
          heading: 'Messages',
          items: messages.value.map((m) => ({
            id: `msg-${m.id}`,
            label: m.subject,
            description: m.from,
            keywords: [m.from, m.snippet],
            onSelect: () => {
              setView(m.view)
              open(m.id)
            },
          })),
        },
      ]}
    />
  )
}

function Shell() {
  useSignals()
  const flip = toggleScheme

  // The theme lives on <html> so the modal and palette (top layer) wear it too.
  useSignalEffect(() => {
    document.documentElement.setAttribute('data-theme', scheme.value)
  })

  useSignalEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        paletteOpen.value = !paletteOpen.peek()
        return
      }
      const t = e.target as HTMLElement | null
      const typing = t?.closest('input, textarea, [contenteditable="true"], dialog') != null
      if (typing || e.metaKey || e.ctrlKey || e.altKey || composeOpen.peek() || paletteOpen.peek())
        return
      if (e.key === 'j') step(1)
      else if (e.key === 'k') step(-1)
      else if (e.key === 'c') {
        e.preventDefault()
        startCompose()
      } else if (e.key === 'r') {
        const m = selected.peek()
        if (m) {
          e.preventDefault()
          startCompose(m)
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  return (
    <div className="gm-app">
      <Sidebar scheme={scheme.value} onScheme={flip} />
      <List />
      <Reader />
      <Compose />
      <Palette onScheme={flip} />
      {/* Keyboard hints float as a glass pill over the content. */}
      <p className="gm-hints" aria-label="Keyboard shortcuts">
        <span>
          <Kbd size="sm">J</Kbd>
          <Kbd size="sm">K</Kbd> move
        </span>
        <span>
          <Kbd size="sm">R</Kbd> reply
        </span>
        <span>
          <Kbd size="sm">C</Kbd> compose
        </span>
        <span>
          <Kbd size="sm">⌘K</Kbd> search
        </span>
      </p>
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  )
}
