'use client'
import { useEffectPropSignal, useSignal, useSignalEffect, useSignals } from '@cascivo/core'
import { CommandMenu } from '@cascivo/components/command-menu'
import { searchScopes, toGroups, toRankedGroups, type SearchIndex } from './index'

export interface SearchDialogProps {
  index: SearchIndex
  open: boolean
  onClose: () => void
  onNavigate: (href: string) => void
}

// Enough for a scope (c:/p:) to still have rows after CommandMenu hides the other scope's.
const RESULT_LIMIT = 50

/** Open a result in a new browser tab (the palette's ⌘↵ / "New tab" action). */
function openInNewTab(href: string) {
  if (typeof window !== 'undefined') window.open(href, '_blank', 'noopener,noreferrer')
}

export function SearchDialog({ index, open, onClose, onNavigate }: SearchDialogProps) {
  useSignals()
  // CommandMenu clears its input on open without reporting it, so the query is cleared here
  // whenever the dialog closes, or a stale ranking would greet the next open.
  const isOpen = useEffectPropSignal(open)
  const query = useSignal('')
  useSignalEffect(() => {
    if (!isOpen.value) query.value = ''
  })

  const q = query.value
  // Empty query: the browsable grouped list. Otherwise SearchIndex ranks and CommandMenu only
  // renders (see toRankedGroups).
  const groups =
    q.trim() === ''
      ? toGroups(index.all(), onNavigate, openInNewTab)
      : toRankedGroups(index.search(q, RESULT_LIMIT), q, onNavigate, openInNewTab)
  return (
    <CommandMenu
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          query.value = ''
          onClose()
        }
      }}
      onQueryChange={(next) => {
        query.value = next
      }}
      groups={groups}
      scopes={searchScopes}
      hotkey={false}
      placeholder="Search… (try c: for components, p: for pages)"
      emptyLabel="No results"
      label="Search"
    />
  )
}
