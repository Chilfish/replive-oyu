import { describe, expect, it } from 'vitest'
import { buildRows, dateAtRow, rowIndexOfDate, rowIndexOfMessage } from './rows'
import type { Message } from './schema'

function message(id: string, date: string, ts: number, senderId = 's'): Message {
  return {
    id,
    roomId: 'r',
    senderId,
    type: 'text',
    text: id,
    createdAt: '',
    date,
    ts,
  }
}

function messageRows(messages: Message[]) {
  return buildRows(messages).filter((row) => row.kind === 'message')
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
    expect(rows.filter((row) => row.kind === 'date').map((row) => row.date)).toEqual(['2025-04-18', '2025-04-19'])
  })

  it('buildRows_dateRow_countsMessagesOfThatDate', () => {
    const rows = buildRows([message('a', '2025-04-18', 1000), message('b', '2025-04-18', 2000)])
    expect(rows[0]).toMatchObject({ kind: 'date', count: 2 })
  })

  it('buildRows_sameSenderWithin5Minutes_marksOnlyFirstOfGroup', () => {
    // Given：同发送者间隔 1 分钟
    const rows = buildRows([message('a', '2025-04-18', 0), message('b', '2025-04-18', 60_000)])
    // When
    const flags = messageRows([message('a', '2025-04-18', 0), message('b', '2025-04-18', 60_000)])
    // Then
    expect(flags.map((row) => row.kind === 'message' && row.startsBurst)).toEqual([true, false])
    expect(rows.length).toBe(3)
  })

  it('buildRows_sameSenderWithin5Minutes_keepsAvatarForWholeGroup', () => {
    // 组内第二条不重复头像，但第一天首条必须标出发送人。
    const rows = messageRows([message('a', '2025-04-18', 0), message('b', '2025-04-18', 60_000)])
    expect(rows.map((row) => row.kind === 'message' && row.startsSender)).toEqual([true, false])
  })

  it('buildRows_sameSenderAfter5Minutes_startsNewGroup', () => {
    const rows = messageRows([message('a', '2025-04-18', 0), message('b', '2025-04-18', 6 * 60_000)])
    expect(rows.map((row) => row.kind === 'message' && row.startsBurst)).toEqual([true, true])
  })

  it('buildRows_sameSenderAfter5Minutes_keepsAvatarSuppressed', () => {
    // 同一人隔 6 分钟：要重新显示时间，但头像与昵称仍属同一段发言，不重复。
    const rows = messageRows([message('a', '2025-04-18', 0), message('b', '2025-04-18', 6 * 60_000)])
    expect(rows.map((row) => row.kind === 'message' && row.startsSender)).toEqual([true, false])
  })

  it('buildRows_newDay_resetsGrouping', () => {
    const rows = messageRows([message('a', '2025-04-18', 0), message('b', '2025-04-19', 60_000)])
    expect(rows.map((row) => row.kind === 'message' && row.startsBurst)).toEqual([true, true])
  })

  it('buildRows_senderSwitch_restartsBurst', () => {
    const rows = messageRows([message('a', '2025-04-18', 0, 'x'), message('b', '2025-04-18', 60_000, 'y')])
    expect(rows.map((row) => row.kind === 'message' && row.startsBurst)).toEqual([true, true])
  })
})

describe('rowIndex helpers', () => {
  const rows = buildRows([message('a', '2025-04-18', 0), message('b', '2025-04-19', 60_000)])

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

describe('dateAtRow', () => {
  const rows = buildRows([message('a', '2025-04-18', 0), message('b', '2025-04-19', 60_000)])

  it('dateAtRow_messageRow_returnsOwningDate', () => {
    expect(dateAtRow(rows, 1)).toBe('2025-04-18')
    expect(dateAtRow(rows, 3)).toBe('2025-04-19')
  })

  it('dateAtRow_outOfRange_clampsToLastKnownDate', () => {
    expect(dateAtRow(rows, 999)).toBe('2025-04-19')
  })

  it('dateAtRow_emptyRows_returnsNull', () => {
    expect(dateAtRow([], 0)).toBeNull()
  })
})
