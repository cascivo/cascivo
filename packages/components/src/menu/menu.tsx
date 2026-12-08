'use client'

import { Children, createContext, isValidElement } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { useSignalEffect, useSignals, useTypeahead } from '@cascivo/core'
import { usePopover } from '../popover/use-popover'
import type { UsePopoverReturn } from '../popover/use-popover'
import styles from './menu.module.css'

const MenuContext = createContext<UsePopoverReturn | null>(null)

export interface MenuProps {
  children: ReactNode
}

function MenuPanelInner({ ctx, children }: { ctx: UsePopoverReturn; children: ReactNode }) {
  useSignals()
  const { popoverRef, triggerRef, anchorName, isOpen } = ctx

  // Resolve enabled items from the DOM: skips disabled items AND separators
  // (role="separator"), which the old nextElementSibling walk did not.
  const enabledItems = (): HTMLElement[] => {
    const panel = popoverRef.current
    if (!panel) return []
    return Array.from(
      panel.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'),
    )
  }

  const focusItem = (resolve: (items: HTMLElement[], current: number) => number): void => {
    const items = enabledItems()
    if (items.length === 0) return
    const current = items.indexOf(document.activeElement as HTMLElement)
    items[resolve(items, current)]?.focus()
  }

  // Type-to-select: jump to the first enabled item whose label starts with the query.
  const typeahead = useTypeahead({
    onMatch: (query) => {
      const match = enabledItems().find((el) =>
        (el.textContent ?? '').trim().toLowerCase().startsWith(query),
      )
      match?.focus()
    },
  })

  // Focus follows the popover's real state, from its `toggle` event. Focusing on `isOpen` ran
  // before `showPopover()` (a child's effect runs before its provider's), so `focus()` hit a
  // hidden node, did nothing, and arrows, Home/End and typeahead never reached the menu.
  useSignalEffect(() => {
    const panel = popoverRef.current
    if (!panel) return
    const onToggle = (e: Event) => {
      const { newState } = e as ToggleEvent
      const active = panel.ownerDocument.activeElement
      if (newState === 'open') {
        panel
          .querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
          ?.focus()
      } else if (active === null || active === panel.ownerDocument.body || panel.contains(active)) {
        // Escape, a selection or a light dismiss: hand focus back to the trigger rather than
        // dropping it on <body>; a click elsewhere has already moved it and is left alone.
        triggerRef.current?.focus()
      }
    }
    panel.addEventListener('toggle', onToggle)
    return () => panel.removeEventListener('toggle', onToggle)
  })

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        focusItem((items, i) => (i < 0 ? 0 : (i + 1) % items.length))
        break
      case 'ArrowUp':
        e.preventDefault()
        focusItem((items, i) => (i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length))
        break
      case 'Home':
        e.preventDefault()
        focusItem(() => 0)
        break
      case 'End':
        e.preventDefault()
        focusItem((items) => items.length - 1)
        break
      default:
        typeahead.onKeyDown(e)
    }
  }

  return (
    <div
      ref={popoverRef as React.RefObject<HTMLDivElement>}
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      popover="auto"
      role="menu"
      data-state={isOpen.value ? 'open' : 'closed'}
      style={{ positionAnchor: anchorName } as React.CSSProperties}
      className={styles.panel}
      onKeyDown={handleKeyDown}
    >
      {children}
    </div>
  )
}

function MenuPanel({ children }: { children: ReactNode }) {
  return (
    <MenuContext.Consumer>
      {(ctx) => {
        if (!ctx) throw new Error('MenuPanel must be inside <Menu>')
        return <MenuPanelInner ctx={ctx}>{children}</MenuPanelInner>
      }}
    </MenuContext.Consumer>
  )
}

/** True unless the build's NODE_ENV is 'production'. Read via `globalThis` so this
 * browser-facing source needs no `@types/node`, and it's safe where `process` is absent
 * (bundlers replace `process.env.NODE_ENV` in app builds). Matches `field.tsx`. */
function isDev(): boolean {
  const env = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env
  return env?.NODE_ENV !== 'production'
}

export function Menu({ children }: MenuProps) {
  const popover = usePopover()
  // Partitioned by component IDENTITY, not by position. This used to be
  // `const [trigger, ...items] = childArray`, so wrapping the trigger in a fragment, or
  // putting a conditional item first, silently moved the trigger into the panel and left
  // the menu with nothing to open it — with no error to explain why.
  const childArray = Children.toArray(children)
  const trigger = childArray.find((c) => isValidElement(c) && c.type === MenuTrigger)
  const items = childArray.filter((c) => c !== trigger)

  if (trigger === undefined && isDev()) {
    throw new Error(
      '<Menu> requires a <MenuTrigger> child. It is matched by component identity, so it ' +
        'may appear in any order — but it must be a direct child, not wrapped in a ' +
        'fragment or another component.',
    )
  }

  return (
    <MenuContext.Provider value={popover}>
      {trigger}
      <MenuPanel>{items}</MenuPanel>
    </MenuContext.Provider>
  )
}

export interface MenuTriggerProps {
  children: ReactNode
  /**
   * Invisible accessible name. The catalog convention (see the item-identity table in
   * `docs/AI-RULES.md`); `aria-label` is accepted as an alias for the DOM spelling.
   */
  ariaLabel?: string
  'aria-label'?: string
}

function MenuTriggerInner({
  ctx,
  children,
  ariaLabel,
  'aria-label': ariaLabelDom,
}: {
  ctx: UsePopoverReturn
  children: ReactNode
  ariaLabel?: string
  'aria-label'?: string
}) {
  useSignals()
  const { triggerRef, toggle, open, anchorName, isOpen } = ctx
  // APG menu button: ArrowDown (and ArrowUp) on the closed trigger opens the menu; Enter and
  // Space arrive as a native click. Focus moves in from the panel's `toggle` handler.
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !isOpen.peek()) {
      e.preventDefault()
      open()
    }
  }
  return (
    <button
      ref={triggerRef as React.RefObject<HTMLButtonElement>}
      type="button"
      aria-haspopup="menu"
      aria-expanded={isOpen.value}
      aria-label={ariaLabel ?? ariaLabelDom}
      style={{ anchorName } as React.CSSProperties}
      onClick={toggle}
      onKeyDown={handleKeyDown}
      className={styles.trigger}
    >
      {children}
    </button>
  )
}

export function MenuTrigger({ children, ariaLabel, 'aria-label': ariaLabelDom }: MenuTriggerProps) {
  const name = ariaLabel ?? ariaLabelDom
  return (
    <MenuContext.Consumer>
      {(ctx) => {
        if (!ctx) throw new Error('MenuTrigger must be inside <Menu>')
        return (
          <MenuTriggerInner ctx={ctx} {...(name !== undefined && { ariaLabel: name })}>
            {children}
          </MenuTriggerInner>
        )
      }}
    </MenuContext.Consumer>
  )
}

export interface MenuItemProps {
  children: ReactNode
  onSelect: () => void
  disabled?: boolean
}

export function MenuItem({ children, onSelect, disabled }: MenuItemProps) {
  return (
    <MenuContext.Consumer>
      {(ctx) => {
        if (!ctx) throw new Error('MenuItem must be inside <Menu>')
        const { close } = ctx
        function handleClick() {
          if (disabled) return
          onSelect()
          close()
        }
        function handleKeyDown(e: KeyboardEvent) {
          // Activation only. Arrow/Home/End/typeahead navigation is handled by the
          // menu panel (see MenuPanelInner) so disabled items and separators are
          // skipped. stopPropagation keeps Space activation from reaching the
          // panel's typeahead buffer.
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            handleClick()
          }
        }
        return (
          <div
            role="menuitem"
            tabIndex={disabled ? -1 : 0}
            aria-disabled={disabled}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            className={styles.item}
          >
            {children}
          </div>
        )
      }}
    </MenuContext.Consumer>
  )
}

export function MenuSeparator() {
  return <div role="separator" className={styles.separator} />
}
