import type { ReactElement } from 'react'
import { LineChart } from '@cascivo/charts'
import { Combobox, CommandMenu, DataTable, type Column, type CommandGroup } from '@cascivo/react'
import { makeOptions, makePoints, makeRows, type Row } from './data'

const columns: Column<Row>[] = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'email', header: 'Email' },
  { key: 'amount', header: 'Amount', sortable: true, align: 'end' },
  { key: 'status', header: 'Status' },
]

/** A scenario builds its data up front, so the mount timer measures rendering only. */
type Scenario = () => () => ReactElement

function table(n: number): Scenario {
  return () => {
    const rows = makeRows(n)
    return () => (
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        selection={{ mode: 'multi' }}
      />
    )
  }
}

function lineChart(n: number): Scenario {
  return () => {
    const series = [{ id: 'a', label: 'Series A', data: makePoints(n) }]
    return () => (
      <LineChart
        series={series}
        x={(d) => d.x}
        y={(d) => d.y}
        title={`${n} points`}
        width={1200}
        height={300}
      />
    )
  }
}

const noop = () => {}

export const SCENARIOS: Record<string, Scenario> = {
  'table-1k': table(1_000),
  'table-10k': table(10_000),
  'combobox-5k': () => {
    const options = makeOptions(5_000)
    return () => <Combobox options={options} ariaLabel="Pick an option" />
  },
  'command-menu-5k': () => {
    const groups: CommandGroup[] = [
      {
        heading: 'Items',
        items: makeOptions(5_000).map((o) => ({ id: o.value, label: o.label, onSelect: noop })),
      },
    ]
    return () => <CommandMenu open onOpenChange={noop} groups={groups} />
  },
  'line-10k': lineChart(10_000),
  'line-150k': lineChart(150_000),
}
