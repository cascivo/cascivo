'use client'

import {
  cn,
  DismissableLayer,
  focusElement,
  Presence,
  useAnchorPosition,
  useRovingFocus,
  useSignal,
  useSignalEffect,
  useSignals,
} from '@cascivo/core'
import { useId, useRef } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import styles from './menubar.module.css'

export interface MenubarItem {
  id: string
  label: ReactNode
  onSelect?: () => void
  disabled?: boolean
}

export interface MenubarMenu {
  id: string
  label: ReactNode
  items: MenubarItem[]
}

export interface MenubarBaseProps {
  menus: MenubarMenu[]
  className?: string
}

/**
 * Exactly one of `ariaLabel` / `aria-label` is required — a menubar landmark with no
 * accessible name is a bug, so this stays enforced by the type rather than a dev warning.
 * `ariaLabel` is the catalog's convention; `aria-label` is the DOM spelling this component
 * shipped with. Both work, mirroring `IconButton`.
 */
export type MenubarProps = MenubarBaseProps &
  ({ ariaLabel: string; 'aria-label'?: never } | { 'aria-label': string; ariaLabel?: never })

export function Menubar({ menus, ariaLabel, 'aria-label': ariaLabelDom, className }: MenubarProps) {
  useSignals()
  const baseId = useId()
  const openId = useSignal<string | null>(null)
  const roving = useRovingFocus({ orientation: 'horizontal', loop: true })
  // Which menu's panel should take focus once it has rendered. A `requestAnimationFrame` after
  // setting `openId` raced the panel's mount and usually found nothing to focus.
  const focusRequest = useSignal<string | null>(null)

  const openMenu = (index: number, focus: boolean): void => {
    const menu = menus[index]
    if (!menu) return
    roving.setActiveIndex(index)
    if (focus) focusRequest.value = menu.id
    openId.value = menu.id
  }

  return (
    <div
      role="menubar"
      aria-label={ariaLabel ?? ariaLabelDom}
      className={cn(styles['menubar'], className)}
    >
      {menus.map((menu, index) => (
        <MenubarTrigger
          key={menu.id}
          menu={menu}
          index={index}
          baseId={baseId}
          openId={openId}
          focusRequest={focusRequest}
          onOpen={(focus) => openMenu(index, focus)}
          // APG menubar: ArrowLeft/ArrowRight inside an open menu close it and open the
          // previous/next one (wrapping), with focus on its first item.
          onMove={(delta) => {
            const next = (index + delta + menus.length) % menus.length
            document.getElementById(`${baseId}-trigger-${menus[next]?.id ?? ''}`)?.focus()
            openMenu(next, true)
          }}
          itemProps={roving.getItemProps(index)}
        />
      ))}
    </div>
  )
}

interface MenubarTriggerProps {
  menu: MenubarMenu
  index: number
  baseId: string
  openId: ReturnType<typeof useSignal<string | null>>
  focusRequest: ReturnType<typeof useSignal<string | null>>
  onOpen: (focus: boolean) => void
  onMove: (delta: 1 | -1) => void
  itemProps: ReturnType<ReturnType<typeof useRovingFocus>['getItemProps']>
}

function MenubarTrigger({
  menu,
  baseId,
  openId,
  focusRequest,
  onOpen,
  onMove,
  itemProps,
}: MenubarTriggerProps) {
  useSignals()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const floatingRef = useRef<HTMLDivElement>(null)
  const isOpen = openId.value === menu.id
  const menuId = `${baseId}-menu-${menu.id}`

  const { anchorStyle, floatingStyle } = useAnchorPosition({
    anchorRef: triggerRef,
    floatingRef,
    placement: 'bottom-start',
    enabled: isOpen,
  })

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    itemProps.onKeyDown(event)
    if (event.defaultPrevented) return
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen(true)
    } else if (event.key === 'Escape') {
      openId.value = null
    }
  }

  const { ref: rovingRef, onKeyDown: _onKeyDown, ...rovingRest } = itemProps

  return (
    <>
      <button
        ref={(el) => {
          triggerRef.current = el
          rovingRef(el)
        }}
        id={`${baseId}-trigger-${menu.id}`}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        data-state={isOpen ? 'open' : 'closed'}
        className={styles['trigger']}
        style={anchorStyle}
        onClick={() => {
          openId.value = isOpen ? null : menu.id
        }}
        onKeyDown={handleKeyDown}
        {...rovingRest}
      >
        {menu.label}
      </button>
      <Presence present={isOpen}>
        <MenubarPanel
          menu={menu}
          menuId={menuId}
          floatingRef={floatingRef}
          floatingStyle={floatingStyle}
          focusRequest={focusRequest}
          onMove={onMove}
          onClose={() => {
            openId.value = null
            focusElement(triggerRef.current)
          }}
        />
      </Presence>
    </>
  )
}

interface MenubarPanelProps {
  menu: MenubarMenu
  menuId: string
  floatingRef: React.RefObject<HTMLDivElement | null>
  floatingStyle: CSSProperties
  focusRequest: ReturnType<typeof useSignal<string | null>>
  onMove: (delta: 1 | -1) => void
  onClose: () => void
}

function MenubarPanel({
  menu,
  menuId,
  floatingRef,
  floatingStyle,
  focusRequest,
  onMove,
  onClose,
}: MenubarPanelProps) {
  // Runs once the panel is in the DOM (and again for a repeat request), so the first item
  // exists when it is focused. The request is consumed so a later click-open does not steal it.
  useSignalEffect(() => {
    if (focusRequest.value !== menu.id) return
    const first = floatingRef.current?.querySelector<HTMLElement>(
      '[role="menuitem"]:not([aria-disabled="true"])',
    )
    if (!first) return
    first.focus()
    focusRequest.value = null
  })

  const handleItemKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const items = Array.from(
      floatingRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"])',
      ) ?? [],
    )
    if (items.length === 0) return
    const current = items.indexOf(event.currentTarget)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      items[(current + 1) % items.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      items[(current - 1 + items.length) % items.length]?.focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      items[0]?.focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      items[items.length - 1]?.focus()
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const forward = event.key === 'ArrowRight'
      // Inline direction follows the writing direction.
      const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
      onMove(forward !== rtl ? 1 : -1)
    }
  }

  return (
    <DismissableLayer onDismiss={onClose}>
      <div
        ref={floatingRef}
        id={menuId}
        role="menu"
        aria-label={typeof menu.label === 'string' ? menu.label : undefined}
        className={styles['panel']}
        style={floatingStyle}
      >
        {menu.items.map((item) => (
          <div
            key={item.id}
            role="menuitem"
            tabIndex={-1}
            aria-disabled={item.disabled}
            className={styles['item']}
            onClick={() => {
              if (item.disabled) return
              item.onSelect?.()
              onClose()
            }}
            onKeyDown={(event) => {
              if (item.disabled) return
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                item.onSelect?.()
                onClose()
              } else {
                handleItemKeyDown(event)
              }
            }}
          >
            {item.label}
          </div>
        ))}
      </div>
    </DismissableLayer>
  )
}
