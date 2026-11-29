import type { Message } from './schema'

export interface MediaCounts {
  text: number
  image: number
  video: number
  unknown: number
}

export function countTypes(messages: Message[]): MediaCounts {
  const counts: MediaCounts = { text: 0, image: 0, video: 0, unknown: 0 }
  for (const message of messages)
    counts[message.type] += 1
  return counts
}

export interface DateCount {
  date: string
  count: number
}

/** 每个 JST 日期的条数，升序。 */
export function countByDate(messages: Message[]): DateCount[] {
  const map = new Map<string, number>()
  for (const message of messages)
    map.set(message.date, (map.get(message.date) ?? 0) + 1)
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }))
}

/** 每月条数，升序。月度粒度比 501 根日柱可读。 */
export function countByMonth(messages: Message[]): DateCount[] {
  const map = new Map<string, number>()
  for (const message of messages) {
    const month = message.date.slice(0, 7)
    map.set(month, (map.get(month) ?? 0) + 1)
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }))
}
