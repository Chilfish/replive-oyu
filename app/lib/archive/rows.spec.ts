import { describe, expect, it } from 'vitest'
import type { Message } from './schema'
import { buildRows, rowIndexOfDate, rowIndexOfMessage } from './rows'

function message(id: string, date: string, ts: number): Message {
  return { id, roomId: 'r', senderId: 's', type: 'text', text: id, createdAt: '', date, ts }
}

describe('buildRows', () => {
  it('buildRows_multipleDates_insertsOneSeparatorPerDate', () => {
    // Given
    const messages = [
      message('a', '2025-04-18', 1000),
      message('b', '2025-04-18', 2000),
      message('c', '2025-04-19', 3000),
    ]
    // When
    const rows = buildRows(messages)
    // Then
    expect(rows.filter(row => row.kind === 'date').map(row => row.date))
      .toEqual(['2025-04-18', '2025-04-19'])
  })

  it('buildRows_dateRow_countsMessagesOfThatDate', () => {
    const rows = buildRows([
      message('a', '2025-04-18', 1000),
      message('b', '2025-04-18', 2000),
    ])
    expect(rows[0]).toMatchObject({ kind: 'date', count: 2 })
  })

  it('buildRows_sameSenderWithin5Minutes_marksOnlyFirstOfGroup', () => {
    // Given：同发送者间隔 1 分钟
    const rows = buildRows([
      message('a', '2025-04-18', 0),
      message('b', '2025-04-18', 60_000),
    ])
    // When
    const flags = rows.filter(row => row.kind === 'message').map(row => row.firstOfGroup)
    // Then
    expect(flags).toEqual([true, false])
  })

  it('buildRows_sameSenderAfter5Minutes_startsNewGroup', () => {
    const rows = buildRows([
      message('a', '2025-04-18', 0),
      message('b', '2025-04-18', 6 * 60_000),
    ])
    expect(rows.filter(row => row.kind === 'message').map(row => row.firstOfGroup))
      .toEqual([true, true])
  })

  it('buildRows_newDay_resetsGrouping', () => {
    const rows = buildRows([
      message('a', '2025-04-18', 0),
      message('b', '2025-04-19', 60_000),
    ])
    expect(rows.filter(row => row.kind === 'message').map(row => row.firstOfGroup))
      .toEqual([true, true])
  })
})

describe('rowIndex helpers', () => {
  const rows = buildRows([
    message('a', '2025-04-18', 0),
    message('b', '2025-04-19', 60_000),
  ])

  it('rowIndexOfMessage_existingId_returnsRowIndex', () => {
    expect(rowIndexOfMessage(rows, 'b')).toBe(3)
  })

  it('rowIndexOfMessage_missingId_returnsNegative', () => {
    expect(rowIndexOfMessage(rows, 'zzz')).toBe(-1)
  })

  it('rowIndexOfDate_existingDate_returnsSeparatorIndex', () => {
    expect(rowIndexOfDate(rows, '2025-04-19')).toBe(2)
  })
})
