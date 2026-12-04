import type { Message } from './schema'

export interface TimelineRowDate {
  kind: 'date'
  key: string
  date: string
  count: number
}

export interface TimelineRowMessage {
  kind: 'message'
  key: string
  message: Message
  /** 同发送者连续发言且间隔不足窗口，不重复时间与昵称。 */
  startsBurst: boolean
  /** 发言人变化或当天第一条，需要重新标注头像与昵称。 */
  startsSender: boolean
}

export type TimelineRow = TimelineRowDate | TimelineRowMessage

export const GROUP_WINDOW_MINUTES = 5

/**
 * 消息摊平成「日期行 + 消息行」。
 * 同一 JST 日期只出现一个日期行；连续同一发送者且间隔不足 5 分钟算同一组，
 * 组内不重复时间，跨组才重新给出发言人。
 */
export function buildRows(messages: Message[]): TimelineRow[] {
  const rows: TimelineRow[] = []
  const perDay = new Map<string, number>()
  for (const message of messages) perDay.set(message.date, (perDay.get(message.date) ?? 0) + 1)

  let currentDate: string | null = null
  let previous: Message | null = null

  for (const message of messages) {
    const startsDay = message.date !== currentDate
    if (startsDay) {
      currentDate = message.date
      rows.push({
        kind: 'date',
        key: `date-${message.date}`,
        date: message.date,
        count: perDay.get(message.date) ?? 0,
      })
      previous = null
    }

    const startsSender = startsDay || !previous || previous.senderId !== message.senderId
    const startsBurst =
      startsSender || Math.abs((previous?.ts ?? message.ts) - message.ts) >= GROUP_WINDOW_MINUTES * 60 * 1000

    rows.push({
      kind: 'message',
      key: message.id,
      message,
      startsBurst,
      startsSender,
    })
    previous = message
  }

  return rows
}

export function rowIndexOfMessage(rows: TimelineRow[], messageId: string): number {
  return rows.findIndex((row) => row.kind === 'message' && row.message.id === messageId)
}

export function rowIndexOfDate(rows: TimelineRow[], date: string): number {
  return rows.findIndex((row) => row.kind === 'date' && row.date === date)
}

/** 平铺行里当前日期的最早位置，用于滚动时的顶部日期浮层。 */
export function dateAtRow(rows: TimelineRow[], index: number): string | null {
  for (let i = Math.min(index, rows.length - 1); i >= 0; i--) {
    const row = rows[i]
    if (row?.kind === 'date') return row.date
  }
  return null
}
