import { useMemo } from 'react'
import { useOutletContext } from 'react-router'
import { Heatmap } from '~/components/shared/heatmap'
import type { RoomOutletContext } from '~/lib/archive/context'
import { countByDate, countByHour, countByMonth, countByWeekday, countTypes, longestStreak } from '~/lib/archive/stats'
import { generateSEOMeta } from '~/lib/seo'
import { dateLabel } from '~/lib/time'
import { cn } from '~/lib/utils'
import type { Route } from './+types/room-stats'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '统计' })
}

export default function RoomStats(_: Route.ComponentProps) {
  const { data } = useOutletContext<RoomOutletContext>()
  const { messages } = data

  const stats = useMemo(() => {
    const types = countTypes(messages)
    const byDate = countByDate(messages)
    const byMonth = countByMonth(messages)
    const byWeekday = countByWeekday(messages)
    const byHour = countByHour(messages)
    const maxMonth = byMonth.reduce((n, item) => Math.max(n, item.count), 0)
    const maxWeekday = byWeekday.reduce((n, item) => Math.max(n, item.count), 0)
    const maxHour = byHour.reduce((n, item) => Math.max(n, item.count), 0)
    return {
      types,
      byDate,
      byMonth,
      byWeekday,
      byHour,
      maxMonth,
      maxWeekday,
      maxHour,
      streak: longestStreak(byDate),
    }
  }, [messages])

  const total = stats.types.text + stats.types.image + stats.types.video + stats.types.unknown
  const first = stats.byDate[0]?.date
  const last = stats.byDate.at(-1)?.date
  const mediaCount = stats.types.image + stats.types.video

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-5">
        <section className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Stat label="消息总数" value={total} />
          <Stat label="活跃天数" value={stats.byDate.length} />
          <Stat label="最长连续" suffix="天" value={stats.streak} />
          <Stat label="图片与视频" value={mediaCount} />
        </section>

        {first && last && (
          <p className="text-muted-foreground text-sm">{`${dateLabel(first)} 至 ${dateLabel(last)}`}</p>
        )}

        <Panel title="活跃日历">
          <Heatmap byDate={stats.byDate} />
        </Panel>

        <Panel title="发言时段">
          <ul className="flex items-end justify-between gap-0.5">
            {stats.byHour.map((item) => (
              <li className="flex flex-1 flex-col items-center gap-1" key={item.hour}>
                <span className="flex h-24 w-full items-end">
                  <span
                    className="w-full rounded-sm bg-foreground/70"
                    style={{ height: `${Math.max(ratio(item.count, stats.maxHour), item.count ? 2 : 0)}%` }}
                  />
                </span>
                {item.hour % 3 === 0 ? (
                  <span className="text-muted-foreground text-xs tabular-nums">{item.hour}</span>
                ) : (
                  <span className="h-4" />
                )}
              </li>
            ))}
          </ul>
        </Panel>

        <div className="grid gap-6 sm:grid-cols-2">
          <Panel title="每月消息数">
            <ul className="flex flex-col gap-1.5">
              {stats.byMonth.map((item) => (
                <li className="flex items-center gap-2 text-xs" key={item.date}>
                  <span className="w-14 shrink-0 text-muted-foreground tabular-nums">{item.date}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-foreground/70"
                      style={{ width: `${ratio(item.count, stats.maxMonth)}%` }}
                    />
                  </span>
                  <span className="w-9 shrink-0 text-right tabular-nums">{item.count}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="星期分布">
            <ul className="flex items-end justify-between gap-1.5">
              {stats.byWeekday.map((item) => (
                <li className="flex flex-1 flex-col items-center gap-1.5" key={item.weekday}>
                  <span className="flex h-24 w-full items-end">
                    <span
                      className="w-full rounded-sm bg-foreground/70"
                      style={{
                        height: `${Math.max(ratio(item.count, stats.maxWeekday), 2)}%`,
                      }}
                    />
                  </span>
                  <span className="text-muted-foreground text-xs tabular-nums">{item.count}</span>
                  <span className="text-muted-foreground text-xs">
                    {['日', '一', '二', '三', '四', '五', '六'][item.weekday]}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function ratio(value: number, max: number): number {
  return max > 0 ? (value / max) * 100 : 0
}

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('flex flex-col gap-3 rounded-xl border bg-card p-4', className)}>
      <h2 className="font-medium text-sm">{title}</h2>
      {children}
    </section>
  )
}

function Stat({ label, value, suffix }: { label: string; value: number; suffix?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-semibold text-3xl tabular-nums tracking-tight">
        {value.toLocaleString('zh-CN')}
        {suffix && <span className="ms-1 font-normal text-base text-muted-foreground">{suffix}</span>}
      </dd>
    </div>
  )
}
