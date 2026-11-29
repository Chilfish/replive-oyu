import { describe, expect, it } from 'vitest'
import { countByDate, countByMonth, countTypes } from './stats'
import type { Message } from './schema'

function message(id: string, type: Message['type'], date: string): Message {
  return { id, roomId: 'r', senderId: 's', type, createdAt: '', date, ts: 0 }
}

describe('countTypes', () => {
  it('countTypes_mixedMessages_countsPerType', () => {
    const counts = countTypes([
      message('a', 'text', '2025-04-18'),
      message('b', 'image', '2025-04-18'),
      message('c', 'image', '2025-04-19'),
      message('d', 'unknown', '2025-04-19'),
    ])
    expect(counts).toEqual({ text: 1, image: 2, video: 0, unknown: 1 })
  })
})

describe('countByDate', () => {
  it('countByDate_multipleDays_sortedAscending', () => {
    const dates = countByDate([
      message('a', 'text', '2025-04-19'),
      message('b', 'text', '2025-04-18'),
      message('c', 'text', '2025-04-18'),
    ])
    expect(dates).toEqual([
      { date: '2025-04-18', count: 2 },
      { date: '2025-04-19', count: 1 },
    ])
  })
})

describe('countByMonth', () => {
  it('countByMonth_aggregatesDaysIntoMonths', () => {
    const months = countByMonth([
      message('a', 'text', '2025-04-18'),
      message('b', 'text', '2025-04-19'),
      message('c', 'text', '2025-05-02'),
    ])
    expect(months).toEqual([
      { date: '2025-04', count: 2 },
      { date: '2025-05', count: 1 },
    ])
  })
})
