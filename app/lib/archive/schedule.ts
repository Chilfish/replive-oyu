import type { Schedule } from './schema'

/**
 * 日程 `type` 是平台原始编码。编码含义来自 dump 里的内容对照：
 * 1 = 线下活动 / 舞台，2 = 电视节目，3 = 直播 / 配信，
 * 4 = 抽选 / 票务，5 = 贩售 / 通贩，6 = 纪念日，8 = 其他公告。
 * 未知编码统一归到「其他」，不猜。
 */
export type ScheduleKind = 'event' | 'tv' | 'stream' | 'ticket' | 'sale' | 'anniversary' | 'other'

const TYPE_OF_CODE: Record<number, ScheduleKind> = {
  1: 'event',
  2: 'tv',
  3: 'stream',
  4: 'ticket',
  5: 'sale',
  6: 'anniversary',
  8: 'other',
}

export const SCHEDULE_KIND_LABEL: Record<ScheduleKind, string> = {
  event: '活动',
  tv: '电视',
  stream: '直播',
  ticket: '票务',
  sale: '贩售',
  anniversary: '纪念日',
  other: '其他',
}

/** 顺序即筛选控件的顺序：先把「她做了什么」放前面，票务与贩售放后面。 */
export const SCHEDULE_KIND_ORDER: ScheduleKind[] = ['event', 'tv', 'stream', 'ticket', 'sale', 'anniversary', 'other']

export function scheduleKind(type: number): ScheduleKind {
  return TYPE_OF_CODE[type] ?? 'other'
}

/** 筛选项：`all` 之外都是具体类型。 */
export type ScheduleFilter = 'all' | ScheduleKind

/** 按类型过滤；`all` 原样返回。输入已按 startAt 升序。 */
export function filterSchedules(schedules: Schedule[], filter: ScheduleFilter): Schedule[] {
  if (filter === 'all') return schedules
  return schedules.filter((item) => scheduleKind(item.type) === filter)
}

export interface ScheduleMonth {
  /** `YYYY-MM`，JST。 */
  month: string
  label: string
  items: Schedule[]
}

/** 按 JST 月份分组，保持传入顺序（升序）。 */
export function groupByMonth(schedules: Schedule[]): ScheduleMonth[] {
  const months: ScheduleMonth[] = []
  const index = new Map<string, ScheduleMonth>()
  for (const item of schedules) {
    const month = jstMonth(item.startAt)
    let bucket = index.get(month)
    if (!bucket) {
      bucket = { month, label: monthLabel(month), items: [] }
      index.set(month, bucket)
      months.push(bucket)
    }
    bucket.items.push(item)
  }
  return months
}

/** ISO → JST `YYYY-MM`。 */
export function jstMonth(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + 9 * 3600 * 1000)
  return shifted.toISOString().slice(0, 7)
}

/** `2026-04` → `2026年4月`。 */
export function monthLabel(month: string): string {
  const [year, value] = month.split('-').map(Number)
  if (!year || !value) return month
  return `${year}年${value}月`
}

/** 是否有足够的信息在列表里展示一行，用于跳过完全空白的条目。 */
export function hasContent(schedule: Schedule): boolean {
  return Boolean(schedule.title || schedule.note || schedule.platform)
}

/** 统计每个筛选类型下的条目数，供控件显示。 */
export function countByKind(schedules: Schedule[]): Record<ScheduleFilter, number> {
  const counts = { all: schedules.length } as Record<ScheduleFilter, number>
  for (const kind of SCHEDULE_KIND_ORDER) counts[kind] = 0
  for (const item of schedules) counts[scheduleKind(item.type)] += 1
  return counts
}
