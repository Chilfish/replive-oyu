import { ArrowUpRightIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Badge } from '~/components/ui/badge'
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '~/components/ui/select'
import type { MediaLookup } from '~/lib/archive/context'
import type { ScheduleFilter } from '~/lib/archive/schedule'
import { groupByMonth, SCHEDULE_KIND_LABEL, SCHEDULE_KIND_ORDER, scheduleKind } from '~/lib/archive/schedule'
import type { MediaEntry, Schedule } from '~/lib/archive/schema'
import { jstDate, jstTime } from '~/lib/time'
import { cn } from '~/lib/utils'

interface ScheduleListProps {
  items: Schedule[]
  lookup: MediaLookup
  counts: Record<ScheduleFilter, number>
  filter: ScheduleFilter
  onFilterChange: (filter: ScheduleFilter) => void
}

/** 按月分组的日程列表。筛选写进 URL，切换不离开这一屏。 */
export function ScheduleList({ items, lookup, counts, filter, onFilterChange }: ScheduleListProps) {
  const months = useMemo(() => groupByMonth(items), [items])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm tabular-nums">{`${counts.all} 条日程`}</p>
        <Select onValueChange={(value) => onFilterChange(value as ScheduleFilter)} value={filter}>
          <SelectTrigger aria-label="按类型筛选" className="w-40" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectPopup>
            <SelectItem value="all">{`全部 ${counts.all}`}</SelectItem>
            {SCHEDULE_KIND_ORDER.map((kind) => (
              <SelectItem disabled={!counts[kind]} key={kind} value={kind}>
                {`${SCHEDULE_KIND_LABEL[kind]} ${counts[kind]}`}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>

      {months.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-muted-foreground text-sm">
          这个类型没有日程。
        </p>
      ) : (
        months.map((month) => (
          <section className="flex flex-col gap-2" key={month.month}>
            <h2 className="font-medium text-muted-foreground text-xs tabular-nums">{month.label}</h2>
            <ul className="overflow-hidden rounded-xl border bg-card">
              {month.items.map((item, index) => (
                <li className={cn(index > 0 && 'border-t')} key={item.id}>
                  <ScheduleRow item={item} lookup={lookup} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}

function ScheduleRow({ item, lookup }: { item: Schedule; lookup: MediaLookup }) {
  const kind = scheduleKind(item.type)
  const date = jstDate(Date.parse(item.startAt))
  const time = jstTime(Date.parse(item.startAt))
  const cover = lookup.entryOf(item.coverUrl)
  const platformLink = item.platform && /^https?:\/\//.test(item.platform) ? item.platform : undefined

  return (
    <div className="flex items-start gap-3 px-3 py-3 sm:gap-4 sm:px-4">
      <div className="flex w-14 shrink-0 flex-col items-start gap-0.5 pt-0.5 tabular-nums">
        <span className="font-medium text-xs leading-none">{`${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`}</span>
        <span className="text-muted-foreground text-xs leading-none">{time}</span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 text-sm leading-snug [overflow-wrap:anywhere]">{item.title ?? '（无标题）'}</p>
          <Badge className="shrink-0" size="sm" variant={kind === 'stream' ? 'info' : 'outline'}>
            {SCHEDULE_KIND_LABEL[kind]}
          </Badge>
        </div>

        {item.platform && !platformLink && <p className="text-muted-foreground text-xs">{item.platform}</p>}
        {item.note && <p className="line-clamp-2 text-muted-foreground text-xs leading-relaxed">{item.note}</p>}

        <div className="flex items-center gap-3">
          {platformLink && (
            <a
              className="inline-flex items-center gap-1 text-primary text-xs underline underline-offset-2"
              href={platformLink}
              rel="noopener noreferrer"
              target="_blank"
            >
              链接
              <ArrowUpRightIcon aria-hidden="true" className="size-3" />
            </a>
          )}
          {item.estimated && <span className="text-muted-foreground text-xs">预定</span>}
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
