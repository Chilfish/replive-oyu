const JST_OFFSET_MS = 9 * 60 * 60 * 1000
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function shifted(ts: number): Date {
  return new Date(ts + JST_OFFSET_MS)
}

/** 毫秒时间戳 → JST 的 `YYYY-MM-DD`。 */
export function jstDate(ts: number): string {
  const d = shifted(ts)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** 毫秒时间戳 → JST 的 `HH:mm`。 */
export function jstTime(ts: number): string {
  const d = shifted(ts)
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

/** 毫秒时间戳 → JST 的 `M月D日`。 */
export function jstMonthDay(ts: number): string {
  const d = shifted(ts)
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`
}

/** `YYYY-MM-DD` → `2025年4月18日（金）`。 */
export function dateLabel(date: string): string {
  const parts = date.split('-').map(Number)
  const year = parts[0]
  const month = parts[1]
  const day = parts[2]
  if (!year || !month || !day)
    return date
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return `${year}年${month}月${day}日（${WEEKDAYS[weekday]}）`
}

/** 今天 / 昨天 / 完整日期。`today` 传 JST 的 `YYYY-MM-DD`。 */
export function relativeDateLabel(date: string, today: string): string {
  if (date === today)
    return '今天'
  if (date === shiftDay(today, -1))
    return '昨天'
  return dateLabel(date)
}

export function shiftDay(date: string, days: number): string {
  const parts = date.split('-').map(Number)
  const year = parts[0] ?? 1970
  const month = parts[1] ?? 1
  const day = parts[2] ?? 1
  const d = new Date(Date.UTC(year, month - 1, day + days))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** `YYYY-MM-DD` → `4月18日`。 */
export function dateShort(date: string): string {
  const parts = date.split('-').map(Number)
  const month = parts[1]
  const day = parts[2]
  return month && day ? `${month}月${day}日` : date
}

/** 毫秒时间戳间隔是否小于 `minutes` 分钟。 */
export function withinMinutes(a: number, b: number, minutes: number): boolean {
  return Math.abs(a - b) < minutes * 60 * 1000
}

/** JST 的今天，`YYYY-MM-DD`。 */
export function todayJst(): string {
  return jstDate(Date.now())
}
