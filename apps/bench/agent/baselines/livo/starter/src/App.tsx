'use client'
import { signal, useSignals, type SideNavItem } from '@cascivo/react'
import { Shell } from './Shell'
import { Dashboard } from './sections/Dashboard'
import { Reports } from './sections/Reports'
import { Settings } from './sections/Settings'

type Section = 'dashboard' | 'reports' | 'settings'

const section = signal<Section>('dashboard')

export default function App() {
  useSignals()

  const navItems: SideNavItem[] = [
    {
      label: 'Dashboard',
      active: section.value === 'dashboard',
      onClick: (e) => {
        e.preventDefault()
        section.value = 'dashboard'
      },
    },
    {
      label: 'Reports',
      active: section.value === 'reports',
      onClick: (e) => {
        e.preventDefault()
        section.value = 'reports'
      },
    },
    {
      label: 'Settings',
      active: section.value === 'settings',
      onClick: (e) => {
        e.preventDefault()
        section.value = 'settings'
      },
    },
  ]

  return (
    <Shell navItems={navItems}>
      {section.value === 'dashboard' && <Dashboard />}
      {section.value === 'reports' && <Reports />}
      {section.value === 'settings' && <Settings />}
    </Shell>
  )
}
