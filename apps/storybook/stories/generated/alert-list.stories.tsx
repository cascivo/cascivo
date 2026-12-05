// AUTO-GENERATED — do not edit; run `pnpm stories:generate`.
import type { Meta, StoryObj } from '@storybook/react-vite'
import { AlertList } from '@cascivo/react'

const meta: Meta = {
  title: 'Display/AlertList',
}
export default meta
type Story = StoryObj

export const Acknowledge: Story = {
  name: 'Acknowledge',
  render: () => (
    <AlertList
      items={[
        { id: 'a1', severity: 'critical', raisedAt: 2, title: 'Engine fire' },
        { id: 'a2', severity: 'low', raisedAt: 1, title: 'Door open' },
      ]}
      onSelect={() => {}}
      onAcknowledge={() => {}}
    />
  ),
}

export const UnacknowledgedOnly: Story = {
  name: 'Unacknowledged only',
  render: () => (
    <AlertList
      unackedOnly
      items={[
        { id: 'a1', severity: 'critical', raisedAt: 2, title: 'Engine fire' },
        { id: 'a2', severity: 'low', raisedAt: 1, title: 'Door open' },
      ]}
      onAcknowledge={() => {}}
    />
  ),
}
