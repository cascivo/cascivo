import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DatePicker } from '../date-picker/date-picker'
import { DateRangePicker } from '../date-range-picker/date-range-picker'
import { Calendar } from './calendar'

// The grid's days are midnight UTC, which is the evening before in all of the Americas.
const zone = process.env['TZ']
beforeAll(() => {
  process.env['TZ'] = 'America/Los_Angeles'
})
afterAll(() => {
  if (zone === undefined) delete process.env['TZ']
  else process.env['TZ'] = zone
})
afterEach(cleanup)

const FRI_1_JAN = new Date(Date.UTC(2027, 0, 1))

describe('west of Greenwich', () => {
  it('runs in a western zone, or proves nothing', () => {
    expect(FRI_1_JAN.getDate()).toBe(31)
  })

  it('names the month, the day and the weekday above it', () => {
    render(<Calendar defaultValue={FRI_1_JAN} locale="en-US" />)
    expect(screen.getAllByText('January 2027').length).toBeGreaterThan(0)
    const day = screen.getByRole('gridcell', { name: 'Friday, January 1, 2027' })
    expect(day).toHaveTextContent('1')
    const column = [...day.closest('tr')!.children].findIndex((cell) => cell.contains(day))
    expect(screen.getAllByRole('columnheader')[column]).toHaveTextContent('Fri')
  })

  it('shows the picked day in a format of the caller', () => {
    render(
      <DatePicker
        value="2027-01-01"
        locale="en-US"
        format={{ weekday: 'short', day: 'numeric', month: 'short' }}
      />,
    )
    expect(screen.getByRole('combobox')).toHaveValue('Fri, Jan 1')
  })

  it('shows a range from its first to its last day', () => {
    const end = new Date(Date.UTC(2027, 0, 31))
    render(<DateRangePicker defaultValue={{ start: FRI_1_JAN, end }} locale="en-US" />)
    const trigger = screen.getByRole('combobox')
    expect(trigger).toHaveTextContent('Jan 1, 2027 → Jan 31, 2027')
    fireEvent.click(trigger)
    expect(screen.getAllByText('January 2027').length).toBeGreaterThan(0)
  })
})
