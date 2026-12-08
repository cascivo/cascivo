/**
 * Scenes for `keyboard.browser.test.ts`. Bundled once into an IIFE and mounted one scene per
 * page load, so every assertion runs against real focus, a real top layer and real layout —
 * the three things jsdom fakes (it focuses hidden nodes, has no `showModal()`, and has no
 * boxes to overflow).
 */
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { ReactNode } from 'react'
import { useSignalState } from '@cascivo/core'
import '../../../tokens/src/index.css'
import '../../../themes/src/light.css'
import { AlertDialog } from '../../src/alert-dialog/alert-dialog'
import { DatePicker } from '../../src/date-picker/date-picker'
import { DateRangePicker } from '../../src/date-range-picker/date-range-picker'
import { Menu, MenuItem, MenuSeparator, MenuTrigger } from '../../src/menu/menu'
import { Menubar } from '../../src/menubar/menubar'
import { TreeView } from '../../src/tree-view/tree-view'

declare global {
  interface Window {
    __mount: (scene: string) => Promise<void>
    __log: string[]
  }
}

const log = (entry: string): void => {
  window.__log.push(entry)
}

function AlertScene() {
  const [open, setOpen] = useSignalState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Delete project
      </button>
      <button type="button" onClick={() => log('behind')}>
        Behind
      </button>
      <AlertDialog
        open={open.value}
        title="Delete project?"
        description="This cannot be undone."
        onConfirm={() => log('confirm')}
        onCancel={() => log('cancel')}
        onOpenChange={(next) => setOpen(next)}
      />
    </>
  )
}

const SCENES: Record<string, () => ReactNode> = {
  menu: () => (
    <>
      <button type="button">Before</button>
      <Menu>
        <MenuTrigger>Actions</MenuTrigger>
        <MenuItem onSelect={() => log('edit')}>Edit</MenuItem>
        <MenuItem onSelect={() => log('archive')} disabled>
          Archive
        </MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={() => log('duplicate')}>Duplicate</MenuItem>
        <MenuItem onSelect={() => log('delete')}>Delete</MenuItem>
      </Menu>
    </>
  ),
  tree: () => (
    <TreeView
      ariaLabel="Files"
      defaultExpanded={['root', 'mid']}
      onValueChange={(v) => log(`select:${String(v)}`)}
      items={[
        {
          id: 'root',
          label: 'root',
          children: [
            {
              id: 'mid',
              label: 'mid',
              children: [
                { id: 'leaf-a', label: 'leaf-a' },
                { id: 'leaf-b', label: 'leaf-b' },
              ],
            },
            { id: 'mid-2', label: 'mid-2' },
          ],
        },
        { id: 'after', label: 'after' },
      ]}
    />
  ),
  alert: () => <AlertScene />,
  'date-picker': () => <DatePicker label="Due date" defaultValue="2026-03-14" />,
  'date-picker-empty': () => <DatePicker label="Due date" />,
  'date-range-picker': () => (
    <>
      <DateRangePicker />
      <p>After the picker</p>
    </>
  ),
  menubar: () => (
    <Menubar
      ariaLabel="Main"
      menus={[
        {
          id: 'file',
          label: 'File',
          items: [
            { id: 'new', label: 'New' },
            { id: 'open', label: 'Open' },
          ],
        },
        { id: 'edit', label: 'Edit', items: [{ id: 'undo', label: 'Undo' }] },
        { id: 'view', label: 'View', items: [{ id: 'zoom', label: 'Zoom' }] },
      ]}
    />
  ),
}

window.__log = []
window.__mount = (scene) => {
  const render = SCENES[scene]
  const host = document.getElementById('root')
  if (!render || !host) throw new Error(`unknown scene ${scene}`)
  // Synchronous commit, then a frame, so effects (listeners, `showModal()`) are attached
  // before the test's first key press.
  const root = createRoot(host)
  flushSync(() => root.render(<main>{render()}</main>))
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
}
