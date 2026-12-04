import { ArrowLeftIcon, CalendarOffIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ScheduleList } from '~/components/shared/schedule-list'
import { LoadError } from '~/components/shared/states'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '~/components/ui/empty'
import { SegmentedControl, SegmentedControlItem } from '~/components/ui/segmented-control'
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '~/components/ui/select'
import { oshiLoader } from '~/lib/archive/loaders'
import { createMediaTools } from '~/lib/archive/media'
import type { ScheduleFilter } from '~/lib/archive/schedule'
import {
  countByKind,
  filterSchedules,
  hasContent,
  jstMonth,
  monthOptions,
  SCHEDULE_KIND_LABEL,
  SCHEDULE_KIND_ORDER,
  splitSchedules,
} from '~/lib/archive/schedule'
import { generateSEOMeta } from '~/lib/seo'
import type { Route } from './+types/oshi-schedule'

type Range = 'upcoming' | 'past'

function parseKind(value: string | null): ScheduleFilter {
  return SCHEDULE_KIND_ORDER.includes(value as never) ? (value as ScheduleFilter) : 'all'
}

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '日程' })
}

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return oshiLoader(params.slug ?? '')
}

export default function OshiSchedule({ loaderData }: Route.ComponentProps) {
  const { oshi, slug, detail, media, error } = loaderData
  const [params, setParams] = useSearchParams()

  const lookup = useMemo(() => createMediaTools(media), [media])
  const split = useMemo(
    () => splitSchedules((detail?.schedules ?? []).filter(hasContent), detail?.now ?? Date.now()),
    [detail],
  )
  const pastMonths = useMemo(() => monthOptions(split.past), [split.past])

  const range: Range = params.get('range') === 'past' ? 'past' : 'upcoming'
  const kind = parseKind(params.get('kind'))
  // 往期默认最近的一个月；URL 里的月份不存在时回落到第一个。
  const requestedMonth = params.get('month')
  const month = pastMonths.some((item) => item.month === requestedMonth)
    ? (requestedMonth as string)
    : (pastMonths[0]?.month ?? '')

  const sourceStack = useMemo(() => {
    if (range === 'upcoming') return split.upcoming
    const inMonth = split.past.filter((item) => jstMonth(item.startAt) === month)
    return [...inMonth].reverse()
  }, [range, split, month])

  const counts = useMemo(() => countByKind(sourceStack), [sourceStack])
  const filtered = useMemo(() => filterSchedules(sourceStack, kind), [sourceStack, kind])

  if (error || !oshi || !detail) return <LoadError message={error ?? '艺人不存在'} />

  const name = detail.summary.user?.displayName ?? oshi.name ?? '艺人'
  const canBrowsePast = pastMonths.length > 0

  function update(next: Record<string, string | null>) {
    setParams((prev) => {
      for (const [key, value] of Object.entries(next)) {
        if (value === null) prev.delete(key)
        else prev.set(key, value)
      }
      return prev
    })
  }

  return (
    <div className="min-h-svh bg-canvas">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-5 py-6 sm:py-10">
        <Link
          className="inline-flex w-fit items-center gap-1.5 text-muted-foreground text-sm hover:text-foreground"
          to={`/oshi/${slug ?? oshi.id}`}
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {name}
        </Link>

        <h1 className="font-heading font-semibold text-xl">日程</h1>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl className="self-start">
            <SegmentedControlItem
              aria-current={range === 'upcoming' ? 'page' : undefined}
              onClick={() => update({ range: null, kind: null, month: null })}
            >
              未来 30 天
            </SegmentedControlItem>
            <SegmentedControlItem
              aria-current={range === 'past' ? 'page' : undefined}
              disabled={!canBrowsePast}
              onClick={() => update({ range: 'past', kind: null, month: null })}
            >
              往期
            </SegmentedControlItem>
          </SegmentedControl>

          <div className="flex items-center gap-2">
            {range === 'past' && canBrowsePast && (
              <Select
                items={pastMonths.map((item) => ({ label: item.label, value: item.month }))}
                onValueChange={(value) => update({ month: value, kind: null })}
                value={month}
              >
                <SelectTrigger aria-label="选择月份" className="w-32" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {pastMonths.map((item) => (
                    <SelectItem key={item.month} value={item.month}>
                      {`${item.label} · ${item.count}`}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            )}
            {sourceStack.length > 0 && (
              <Select
                items={[
                  { label: '全部类型', value: 'all' },
                  ...SCHEDULE_KIND_ORDER.map((item) => ({
                    label: SCHEDULE_KIND_LABEL[item],
                    value: item as string,
                  })),
                ]}
                onValueChange={(value) => update({ kind: value === 'all' ? null : value })}
                value={kind}
              >
                <SelectTrigger aria-label="按类型筛选" className="w-32" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  <SelectItem value="all">全部类型</SelectItem>
                  {SCHEDULE_KIND_ORDER.map((item) => (
                    <SelectItem disabled={!counts[item]} key={item} value={item}>
                      {`${SCHEDULE_KIND_LABEL[item]} · ${counts[item]}`}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            )}
          </div>
        </div>

        <p className="text-muted-foreground text-xs tabular-nums">{`${counts.all} 条日程`}</p>

        {filtered.length > 0 ? (
          <ScheduleList grouped={range === 'upcoming'} items={filtered} lookup={lookup} />
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CalendarOffIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{kind === 'all' ? '这里没有日程' : '这个类型下没有日程'}</EmptyTitle>
              <EmptyDescription>
                {kind === 'all'
                  ? range === 'upcoming'
                    ? '未来 30 天内没有安排，可以切到往期回看。'
                    : '这个月没有记录，换一个月份再试。'
                  : '换成「全部」可以看到其它类型。'}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </main>
    </div>
  )
}
