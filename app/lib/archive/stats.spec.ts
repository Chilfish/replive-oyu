import { describe, expect, it } from 'vitest'
import type { Message } from './schema'
import {
  buildHeatmap,
  countByDate,
  countByHour,
  countByMonth,
  countByWeekday,
  countTypes,
  longestStreak,
} from './stats'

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

describe('countByWeekday', () => {
  it('countByWeekday_2025-04-18IsFriday_bucketsIntoFriday', () => {
    // 2025-04-18 是周五，对应下标 5。
    const counts = countByWeekday([
      message('a', 'text', '2025-04-18'),
      message('b', 'text', '2025-04-18'),
      message('c', 'text', '2025-04-20'),
    ])
    expect(counts).toHaveLength(7)
    expect(counts[5]).toEqual({ weekday: 5, count: 2 })
    expect(counts[0]).toEqual({ weekday: 0, count: 1 })
  })
})

describe('buildHeatmap', () => {
  it('buildHeatmap_alignsFirstWeekToMonday', () => {
    // 2025-04-18 是周五，所在周从 2025-04-14 周一开始。
    const { weeks } = buildHeatmap([{ date: '2025-04-18', count: 3 }])
    expect(weeks[0]?.start).toBe('2025-04-14')
    expect(weeks[0]?.cells[4]).toEqual({
      date: '2025-04-18',
      count: 3,
      weekday: 4,
    })
  })

  it('buildHeatmap_padsLeadingAndTrailingCellsWithNull', () => {
    const { weeks } = buildHeatmap([{ date: '2025-04-18', count: 3 }])
    const cells = weeks[0]?.cells ?? []
    expect(cells.slice(0, 4).every((cell) => cell === null)).toBe(true)
    expect(cells.slice(5).every((cell) => cell === null)).toBe(true)
  })

  it('buildHeatmap_missingDateInRange_countsAsZero', () => {
    const { weeks } = buildHeatmap([
      { date: '2025-04-14', count: 1 },
      { date: '2025-04-16', count: 2 },
    ])
    expect(weeks[0]?.cells[1]).toEqual({
      date: '2025-04-15',
      count: 0,
      weekday: 1,
    })
  })

  it('buildHeatmap_emptyInput_returnsEmpty', () => {
    expect(buildHeatmap([])).toEqual({ weeks: [], months: [] })
  })

  it('buildHeatmap_labelsOncePerMonthAndCarriesYearOnChange', () => {
    const { months } = buildHeatmap([
      { date: '2025-12-01', count: 1 },
      { date: '2026-01-31', count: 1 },
    ])
    // 12月 是首次出现，带年份；1月 跨年后同样带年份。
    expect(months.map((month) => month.label)).toEqual(['2512月', '261月'])
  })
})

describe('countByHour', () => {
  it('countByHour_utcTimestamps_bucketByJstHour', () => {
    // 2025-04-18T13:00Z = 22:00 JST；2025-04-18T14:30Z = 23:30 JST。
    const counts = countByHour([
      { ...message('a', 'text', '2025-04-18'), ts: Date.parse('2025-04-18T13:00:00Z') },
      { ...message('b', 'text', '2025-04-18'), ts: Date.parse('2025-04-18T14:30:00Z') },
      { ...message('c', 'text', '2025-04-18'), ts: Date.parse('2025-04-18T14:45:00Z') },
    ])
    expect(counts).toHaveLength(24)
    expect(counts[22]?.count).toBe(1)
    expect(counts[23]?.count).toBe(2)
  })
})

describe('longestStreak', () => {
  it('longestStreak_consecutiveDays_countsLongestRun', () => {
    const dates = ['2025-05-01', '2025-05-02', '2025-05-03', '2025-05-06', '2025-05-07'].map((date) => ({
      date,
      count: 1,
    }))
    expect(longestStreak(dates)).toBe(3)
  })

  it('longestStreak_singleDay_returnsOne', () => {
    expect(longestStreak([{ date: '2025-05-01', count: 1 }])).toBe(1)
  })

  it('longestStreak_emptyInput_returnsZero', () => {
    expect(longestStreak([])).toBe(0)
  })

  it('longestStreak_monthBoundary_staysContinuous', () => {
    const dates = ['2025-12-31', '2026-01-01', '2026-01-02'].map((date) => ({ date, count: 1 }))
    expect(longestStreak(dates)).toBe(3)
  })
})
