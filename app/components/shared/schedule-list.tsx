import { ArrowUpRightIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Badge } from '~/components/ui/badge'
import type { MediaLookup } from '~/lib/archive/context'
import { groupByMonth, SCHEDULE_KIND_LABEL, scheduleKind } from '~/lib/archive/schedule'
import type { MediaEntry, Schedule } from '~/lib/archive/schema'
import { jstDate, jstTime } from '~/lib/time'
import { cn } from '~/lib/utils'

interface ScheduleListProps {
  /** 已按展示顺序排好：近期升序，往期倒序。 */
  items: Schedule[]
  lookup: MediaLookup
  /** 是否按月份分组并显示月份标题。单月视图不需要再分组。 */
  grouped?: boolean
}

/** 日程列表。排序、筛选与月份范围由页面负责。 */
export function ScheduleList({ items, lookup, grouped = true }: ScheduleListProps) {
  const months = useMemo(() => groupByMonth(items), [items])

  if (!grouped) {
    return <ScheduleRows items={items} lookup={lookup} />
  }

  return (
    <div className="flex flex-col gap-4">
      {months.map((month) => (
        <section className="flex flex-col gap-2" key={month.month}>
          <h2 className="font-medium text-muted-foreground text-xs tabular-nums">{month.label}</h2>
          <ScheduleRows items={month.items} lookup={lookup} />
        </section>
      ))}
    </div>
  )
}

function ScheduleRows({ items, lookup }: { items: Schedule[]; lookup: MediaLookup }) {
  return (
    <ul className="overflow-hidden rounded-xl border bg-card">
      {items.map((item, index) => (
        <li className={cn(index > 0 && 'border-t')} key={item.id}>
          <ScheduleRow item={item} lookup={lookup} />
        </li>
      ))}
    </ul>
  )
}

function ScheduleRow({ item, lookup }: { item: Schedule; lookup: MediaLookup }) {
  const kind = scheduleKind(item.type)
  const date = jstDate(Date.parse(item.startAt))
  const time = jstTime(Date.parse(item.startAt))
  const cover = lookup.entryOf(item.coverUrl)
  const platformLink = item.platform && /^https?:\/\//.test(item.platform) ? item.platform : undefined
  // 备注首行多为台名或场馆，第二行才是节目说明；只取一行，避免把整段宣传文本摊开。
  const noteLine = item.note?.split('\n').find(Boolean)

  return (
    <div className="flex items-start gap-3 px-3 py-3 sm:gap-4 sm:px-4">
      <div className="flex w-14 shrink-0 flex-col items-start gap-0.5 pt-0.5 tabular-nums">
        <span className="font-medium text-xs leading-none">{`${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`}</span>
        <span className="text-muted-foreground text-xs leading-none">{time}</span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="min-w-0 text-sm leading-snug [overflow-wrap:anywhere]">{item.title ?? '（无标题）'}</p>

        <div className="flex min-w-0 items-center gap-1.5">
          <Badge className="shrink-0" size="sm" variant={kind === 'stream' ? 'info' : 'outline'}>
            {SCHEDULE_KIND_LABEL[kind]}
          </Badge>
          {!platformLink && item.platform && (
            <span className="truncate text-muted-foreground text-xs">{item.platform}</span>
          )}
          {noteLine && !/^https?:/.test(noteLine) && !item.platform && (
            <span className="truncate text-muted-foreground text-xs">{noteLine}</span>
          )}
          {platformLink && (
            <a
              className="inline-flex shrink-0 items-center gap-0.5 text-primary text-xs underline underline-offset-2"
              href={platformLink}
              rel="noopener noreferrer"
              target="_blank"
            >
              链接
              <ArrowUpRightIcon aria-hidden="true" className="size-3" />
            </a>
          )}
        </div>
      </div>

      {cover && <ScheduleCover entry={cover} lookup={lookup} />}
    </div>
  )
}

function ScheduleCover({ entry, lookup }: { entry: MediaEntry; lookup: MediaLookup }) {
  const src = lookup.src(entry, 'w400') ?? lookup.src(entry, 'w1600')
  if (!src) return null
  return (
    <img
      alt=""
      className="size-14 shrink-0 rounded-md object-cover"
      decoding="async"
      height={entry.height}
      loading="lazy"
      src={src}
      width={entry.width}
    />
  )
}
