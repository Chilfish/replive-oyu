import { describe, expect, it } from 'vitest'
import {
  countByKind,
  filterSchedules,
  groupByMonth,
  hasContent,
  jstMonth,
  monthOptions,
  scheduleKind,
  splitSchedules,
} from './schedule'
import type { Schedule } from './schema'

function schedule(id: string, type: number, startAt: string, title = '标题'): Schedule {
  return { id, oshiId: 'o', type, startAt, title }
}

describe('scheduleKind 类型映射', () => {
  it('scheduleKind_knownCodes_mapToKinds', () => {
    expect(scheduleKind(1)).toBe('event')
    expect(scheduleKind(2)).toBe('tv')
    expect(scheduleKind(3)).toBe('stream')
    expect(scheduleKind(6)).toBe('anniversary')
  })

  it('scheduleKind_unknownCode_fallsBackToOther', () => {
    // 原始数据里出现过 4/5/8，未来也可能出现新编码；未识别一律归到「其他」。
    expect(scheduleKind(99)).toBe('other')
    expect(scheduleKind(0)).toBe('other')
  })
})

describe('jstMonth 与月份分组', () => {
  it('jstMonth_utcNewYearsEve_rollsIntoNextJstMonth', () => {
    // 2025-12-31T15:30Z = 2026-01-01 00:30 JST
    expect(jstMonth('2025-12-31T15:30:00.000Z')).toBe('2026-01')
  })

  it('groupByMonth_sameMonthAcrossYears_groupsSeparately', () => {
    const months = groupByMonth([
      schedule('a', 1, '2026-04-01T00:00:00.000Z'),
      schedule('b', 1, '2026-04-20T00:00:00.000Z'),
      schedule('c', 1, '2026-05-01T00:00:00.000Z'),
    ])
    expect(months.map((m) => m.month)).toEqual(['2026-04', '2026-05'])
    expect(months[0]?.items).toHaveLength(2)
    expect(months[0]?.label).toBe('2026年4月')
  })

  it('groupByMonth_emptyInput_returnsEmpty', () => {
    expect(groupByMonth([])).toEqual([])
  })
})

describe('filterSchedules', () => {
  const list = [
    schedule('a', 1, '2026-04-01T00:00:00.000Z'),
    schedule('b', 3, '2026-04-02T00:00:00.000Z'),
    schedule('c', 3, '2026-04-03T00:00:00.000Z'),
  ]

  it('filterSchedules_streamOnly_keepsMatches', () => {
    expect(filterSchedules(list, 'stream').map((s) => s.id)).toEqual(['b', 'c'])
  })

  it('filterSchedules_all_preservesOrderAndCount', () => {
    expect(filterSchedules(list, 'all').map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('countByKind', () => {
  it('countByKind_mixedList_countsAllAndPerKind', () => {
    const counts = countByKind([
      schedule('a', 1, '2026-04-01T00:00:00.000Z'),
      schedule('b', 3, '2026-04-02T00:00:00.000Z'),
      schedule('c', 3, '2026-04-03T00:00:00.000Z'),
      schedule('d', 99, '2026-04-04T00:00:00.000Z'),
    ])
    expect(counts.all).toBe(4)
    expect(counts.event).toBe(1)
    expect(counts.stream).toBe(2)
    expect(counts.other).toBe(1)
    expect(counts.anniversary).toBe(0)
  })
})

describe('splitSchedules', () => {
  const NOW = Date.parse('2026-12-04T00:00:00.000Z')

  it('splitSchedules_threeBuckets_respectBoundaries', () => {
    const split = splitSchedules(
      [
        schedule('past', 1, '2026-12-03T00:00:00.000Z'),
        schedule('today', 1, '2026-12-04T00:00:00.000Z'),
        schedule('soon', 1, '2026-12-20T00:00:00.000Z'),
        schedule('edge', 1, '2027-01-03T00:00:00.000Z'),
        schedule('far', 1, '2027-06-01T00:00:00.000Z'),
      ],
      NOW,
      30,
    )
    expect(split.past.map((item) => item.id)).toEqual(['past', 'today'])
    expect(split.upcoming.map((item) => item.id)).toEqual(['soon', 'edge'])
    expect(split.later.map((item) => item.id)).toEqual(['far'])
  })

  it('splitSchedules_horizonDays_widensUpcoming', () => {
    const list = [schedule('a', 1, '2027-01-20T00:00:00.000Z')]
    expect(splitSchedules(list, NOW, 30).upcoming).toHaveLength(0)
    expect(splitSchedules(list, NOW, 60).upcoming).toHaveLength(1)
  })
})

describe('monthOptions', () => {
  it('monthOptions_countsByJstMonth_newestFirst', () => {
    const options = monthOptions([
      schedule('a', 1, '2026-04-01T00:00:00.000Z'),
      schedule('b', 1, '2026-04-20T00:00:00.000Z'),
      schedule('c', 1, '2026-05-02T00:00:00.000Z'),
    ])
    expect(options.map((item) => item.month)).toEqual(['2026-05', '2026-04'])
    expect(options[1]).toEqual({ month: '2026-04', label: '2026年4月', count: 2 })
  })

  it('monthOptions_utcLastDay_belongsToNextJstMonth', () => {
    // 2026-04-30T15:30Z = JST 5月1日
    const options = monthOptions([schedule('a', 1, '2026-04-30T15:30:00.000Z')])
    expect(options[0]?.month).toBe('2026-05')
  })
})

describe('hasContent', () => {
  it('hasContent_emptySchedule_isFalse', () => {
    expect(hasContent({ id: 'x', oshiId: 'o', type: 1, startAt: '2026-04-01T00:00:00.000Z' })).toBe(false)
    expect(hasContent({ id: 'y', oshiId: 'o', type: 1, startAt: '2026-04-01T00:00:00.000Z', note: '备注' })).toBe(true)
  })
})
