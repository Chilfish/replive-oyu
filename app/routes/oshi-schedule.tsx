import { ArrowLeftIcon, CalendarOffIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ScheduleList } from '~/components/shared/schedule-list'
import { LoadError } from '~/components/shared/states'
import { oshiLoader } from '~/lib/archive/loaders'
import { createMediaTools } from '~/lib/archive/media'
import type { ScheduleFilter } from '~/lib/archive/schedule'
import { countByKind, filterSchedules, hasContent, SCHEDULE_KIND_ORDER } from '~/lib/archive/schedule'
import { generateSEOMeta } from '~/lib/seo'
import type { Route } from './+types/oshi-schedule'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '活动' })
}

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return oshiLoader(params.oshiId ?? '')
}

function parseFilter(value: string | null): ScheduleFilter {
  if (value === 'all') return 'all'
  return SCHEDULE_KIND_ORDER.includes(value as never) ? (value as ScheduleFilter) : 'all'
}

export default function OshiSchedule({ loaderData }: Route.ComponentProps) {
  const { oshi, detail, media, error } = loaderData
  const [params, setParams] = useSearchParams()

  const lookup = useMemo(() => createMediaTools(media), [media])
  const items = useMemo(() => (detail?.schedules ?? []).filter(hasContent), [detail])
  const counts = useMemo(() => countByKind(items), [items])
  const filter = parseFilter(params.get('kind'))
  const filtered = useMemo(() => filterSchedules(items, filter), [items, filter])

  if (error || !oshi || !detail) return <LoadError message={error ?? '艺人不存在'} />

  const name = detail.summary.user?.displayName ?? oshi.name ?? '艺人'

  function setFilter(next: ScheduleFilter) {
    setParams((prev) => {
      if (next === 'all') prev.delete('kind')
      else prev.set('kind', next)
      return prev
    })
  }

  return (
    <div className="min-h-svh bg-canvas">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-6 sm:py-10">
        <Link
          className="inline-flex items-center gap-1.5 text-muted-foreground text-sm hover:text-foreground"
          to={`/oshi/${oshi.id}`}
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {name}
        </Link>

        <header className="flex flex-col gap-1">
          <h1 className="font-heading font-semibold text-xl">活动</h1>
          <p className="text-muted-foreground text-sm">{`${counts.all} 条日程，按 JST`}</p>
        </header>

        {items.length ? (
          <ScheduleList counts={counts} filter={filter} items={filtered} lookup={lookup} onFilterChange={setFilter} />
        ) : (
          <EmptySchedule />
        )}
      </main>
    </div>
  )
}

function EmptySchedule() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border bg-card px-6 py-16 text-center">
      <CalendarOffIcon aria-hidden="true" className="size-8 text-muted-foreground" />
      <p className="font-medium text-sm">这位艺人没有日程记录</p>
      <p className="text-muted-foreground text-sm">归档里的日程只覆盖已抓取的时间范围。</p>
    </div>
  )
}
