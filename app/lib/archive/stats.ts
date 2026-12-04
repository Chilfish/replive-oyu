import type { Message } from './schema'

export interface MediaCounts {
  text: number
  image: number
  video: number
  unknown: number
}

export function countTypes(messages: Message[]): MediaCounts {
  const counts: MediaCounts = { text: 0, image: 0, video: 0, unknown: 0 }
  for (const message of messages) counts[message.type] += 1
  return counts
}

export interface DateCount {
  date: string
  count: number
}

/** 每个 JST 日期的条数，升序。 */
export function countByDate(messages: Message[]): DateCount[] {
  const map = new Map<string, number>()
  for (const message of messages) map.set(message.date, (map.get(message.date) ?? 0) + 1)
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }))
}

/** 每月条数，升序。月度粒度比 501 根日柱可读。 */
export function countByMonth(messages: Message[]): DateCount[] {
  const map = new Map<string, number>()
  for (const message of messages) {
    const month = message.date.slice(0, 7)
    map.set(month, (map.get(month) ?? 0) + 1)
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }))
}

export interface WeekdayCount {
  /** 0 = 周日，与 `Date#getDay` 一致。 */
  weekday: number
  count: number
}

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const

export function weekdayLabel(weekday: number): string {
  return WEEKDAY_LABELS[weekday] ?? ''
}

/** 按星期几聚合。星期由 JST 日期推导，不读运行时时区。 */
export function countByWeekday(messages: Message[]): WeekdayCount[] {
  const counts = Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    count: 0,
  }))
  for (const message of messages) {
    const weekday = jstWeekday(message.date)
    const slot = counts[weekday]
    if (slot) slot.count += 1
  }
  return counts
}

function jstWeekday(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return 0
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

export interface HourCount {
  /** 0-23，JST。 */
  hour: number
  count: number
}

/** 按 JST 小时聚合。小时的来源是 `ts`，与 `date` 同一时区。 */
export function countByHour(messages: Message[]): HourCount[] {
  const counts = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }))
  for (const message of messages) {
    const shifted = new Date(message.ts + 9 * 3600 * 1000)
    const slot = counts[shifted.getUTCHours()]
    if (slot) slot.count += 1
  }
  return counts
}

/**
 * 最长连续有消息的天数。按 `YYYY-MM-DD` 升序比较毫秒差是否为整日，
 * 不依赖运行时时区；`date` 在构建期已固化为 JST 日期。
 */
export function longestStreak(byDate: DateCount[]): number {
  let longest = 0
  let current = 0
  let previous: number | null = null
  for (const item of byDate) {
    const time = Date.parse(`${item.date}T00:00:00Z`)
    current = previous !== null && time - previous === 86_400_000 ? current + 1 : 1
    if (current > longest) longest = current
    previous = time
  }
  return longest
}

export interface HeatmapCell {
  date: string
  count: number
  /** 0 = 周日 … 6 = 周六。 */
  weekday: number
}

export interface HeatmapWeek {
  /** 该周周一的 JST 日期，用作 key。 */
  start: string
  cells: (HeatmapCell | null)[]
}

export interface HeatmapMonth {
  /** `YYYY-MM`。 */
  month: string
  /** 该月在列轴上的起始列。 */
  column: number
  label: string
}

/**
 * 把按日计数铺成 GitHub 式热力图：列是周、行是星期。
 * 起始周对齐到周一，前后留空；月份标签按列位置落一次，跨年时带年份。
 */
export function buildHeatmap(byDate: DateCount[]): {
  weeks: HeatmapWeek[]
  months: HeatmapMonth[]
} {
  if (!byDate.length) return { weeks: [], months: [] }

  const countOf = new Map(byDate.map((item) => [item.date, item.count]))
  const first = byDate[0]?.date
  const last = byDate.at(-1)?.date
  if (!first || !last) return { weeks: [], months: [] }

  const start = shiftDate(first, -((jstWeekday(first) + 6) % 7))
  const end = shiftDate(last, 6 - ((jstWeekday(last) + 6) % 7))
  const weeks: HeatmapWeek[] = []
  const months: HeatmapMonth[] = []
  let lastMonth = ''
  let lastYear = ''

  let cursor = start
  while (cursor <= end) {
    const cells: (HeatmapCell | null)[] = []
    for (let offset = 0; offset < 7; offset++) {
      const date = shiftDate(cursor, offset)
      if (date < first || date > last) {
        cells.push(null)
        continue
      }
      cells.push({ date, count: countOf.get(date) ?? 0, weekday: offset })
    }

    const monthOfColumn = cursor.slice(0, 7)
    if (monthOfColumn !== lastMonth) {
      const year = cursor.slice(0, 4)
      const prefix = year === lastYear ? '' : year.slice(2)
      months.push({
        month: monthOfColumn,
        column: weeks.length,
        label: `${prefix}${Number(cursor.slice(5, 7))}月`,
      })
      lastMonth = monthOfColumn
      lastYear = year
    }

    weeks.push({ start: cursor, cells })
    cursor = shiftDate(cursor, 7)
  }

  return { weeks, months }
}

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const shifted = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days))
  return shifted.toISOString().slice(0, 10)
}
