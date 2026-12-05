// AUTO-GENERATED — do not edit; run `pnpm stories:generate`.
import type { Meta, StoryObj } from '@storybook/react-vite'
import { AlertCounter } from '@cascivo/react'

const meta: Meta = {
  title: 'Display/AlertCounter',
}
export default meta
type Story = StoryObj

export const HeaderTally: Story = {
  name: 'Header tally',
  render: () => (
    <AlertCounter
      items={[
        { id: 'a1', severity: 'critical', raisedAt: 2 },
        { id: 'a2', severity: 'low', raisedAt: 1 },
      ]}
    />
  ),
}
