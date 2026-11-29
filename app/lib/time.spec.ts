import { describe, expect, it } from 'vitest'
import { dateLabel, dateShort, jstDate, jstTime, relativeDateLabel, shiftDay } from './time'

// 2025-04-18T04:49:09.861Z → JST 2025-04-18 13:49
const TS = Date.parse('2025-04-18T04:49:09.861Z')

describe('jstDate', () => {
  it('jstDate_utcLateEvening_rollsToNextJstDay', () => {
    // Given：UTC 15:20 已是 JST 次日 00:20
    const ts = Date.parse('2025-04-18T15:20:56.257Z')
    // Then
    expect(jstDate(ts)).toBe('2025-04-19')
  })

  it('jstDate_middayUtc_keepsSameDay', () => {
    expect(jstDate(TS)).toBe('2025-04-18')
  })
})

describe('jstTime', () => {
  it('jstTime_utcMorning_addsNineHours', () => {
    expect(jstTime(TS)).toBe('13:49')
  })

  it('jstTime_utcLateEvening_wrapsToNextDayHours', () => {
    expect(jstTime(Date.parse('2025-04-18T15:20:56.257Z'))).toBe('00:20')
  })
})

describe('dateLabel', () => {
  it('dateLabel_includesJapaneseWeekday', () => {
    expect(dateLabel('2025-04-18')).toBe('2025年4月18日（金）')
  })

  it('dateLabel_invalidInput_returnsInput', () => {
    expect(dateLabel('')).toBe('')
  })
})

describe('dateShort', () => {
  it('dateShort_dropsYear', () => {
    expect(dateShort('2026-11-27')).toBe('11月27日')
  })
})

describe('relativeDateLabel', () => {
  it('relativeDateLabel_sameDay_returnsToday', () => {
    expect(relativeDateLabel('2026-11-29', '2026-11-29')).toBe('今天')
  })

  it('relativeDateLabel_previousDay_returnsYesterday', () => {
    expect(relativeDateLabel('2026-11-28', '2026-11-29')).toBe('昨天')
  })

  it('relativeDateLabel_olderDate_returnsFullLabel', () => {
    expect(relativeDateLabel('2026-11-27', '2026-11-29')).toBe('2026年11月27日（金）')
  })
})

describe('shiftDay', () => {
  it('shiftDay_acrossMonthBoundary_normalizes', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('shiftDay_acrossYearBoundary_normalizes', () => {
    expect(shiftDay('2026-01-01', -1)).toBe('2025-12-31')
  })
})
