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
  firstOfGroup: boolean
}

export type TimelineRow = TimelineRowDate | TimelineRowMessage

const GROUP_WINDOW_MINUTES = 5

/**
 * 消息摊平成「日期行 + 消息行」。
 * 同一 JST 日期只出现一个日期行；连续同一发送者且间隔不足 5 分钟不重复头像。
 */
export function buildRows(messages: Message[]): TimelineRow[] {
  const rows: TimelineRow[] = []
  const perDay = new Map<string, number>()
  for (const message of messages)
    perDay.set(message.date, (perDay.get(message.date) ?? 0) + 1)

  let currentDate: string | null = null
  let previous: Message | null = null

  for (const message of messages) {
    if (message.date !== currentDate) {
      currentDate = message.date
      rows.push({
        kind: 'date',
        key: `date-${message.date}`,
        date: message.date,
        count: perDay.get(message.date) ?? 0,
      })
      previous = null
    }

    rows.push({
      kind: 'message',
      key: message.id,
      message,
      firstOfGroup: !previous
        || previous.senderId !== message.senderId
        || Math.abs(previous.ts - message.ts) >= GROUP_WINDOW_MINUTES * 60 * 1000,
    })
    previous = message
  }

  return rows
}

export function rowIndexOfMessage(rows: TimelineRow[], messageId: string): number {
  return rows.findIndex(row => row.kind === 'message' && row.message.id === messageId)
}

export function rowIndexOfDate(rows: TimelineRow[], date: string): number {
  return rows.findIndex(row => row.kind === 'date' && row.date === date)
}
