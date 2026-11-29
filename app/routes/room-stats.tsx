import { useMemo } from 'react'
import type { Route } from './+types/room-stats'
import { useOutletContext } from 'react-router'
import { Frame, FramePanel } from '~/components/ui/frame'
import { countByDate, countByMonth, countTypes } from '~/lib/archive/stats'
import type { RoomOutletContext } from '~/lib/archive/context'
import { dateShort } from '~/lib/time'
import { generateSEOMeta } from '~/lib/seo'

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
    const busiest = [...byDate].sort((a, b) => b.count - a.count).slice(0, 5)
    const maxMonth = byMonth.reduce((n, item) => Math.max(n, item.count), 0)
    return { types, byDate, byMonth, busiest, maxMonth }
  }, [messages])

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 overflow-y-auto px-4 py-4">
      <Frame>
        <FramePanel>
          <dl className="grid grid-cols-2 gap-4">
            <Stat
              label="消息总数"
              value={stats.types.text + stats.types.image + stats.types.video + stats.types.unknown}
            />
            <Stat label="有消息的天数" value={stats.byDate.length} />
            <Stat label="图片" value={stats.types.image} />
            <Stat label="视频" value={stats.types.video} />
          </dl>
        </FramePanel>
      </Frame>

      <Frame>
        <FramePanel>
          <h2 className="font-medium text-sm">每月消息数</h2>
          <ul className="mt-3 flex flex-col gap-1.5">
            {stats.byMonth.map(item => (
              <li className="flex items-center gap-2 text-xs" key={item.date}>
                <span className="w-16 shrink-0 text-muted-foreground tabular-nums">{item.date}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-primary/70"
                    style={{ width: `${(item.count / stats.maxMonth) * 100}%` }}
                  />
                </span>
                <span className="w-10 shrink-0 text-right tabular-nums">{item.count}</span>
              </li>
            ))}
          </ul>
        </FramePanel>
      </Frame>

      <Frame>
        <FramePanel>
          <h2 className="font-medium text-sm">消息最多的几天</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {stats.busiest.map(item => (
              <li className="flex items-baseline justify-between gap-3" key={item.date}>
                <span>{dateShort(item.date)}</span>
                <span className="text-muted-foreground tabular-nums">{item.count} 条</span>
              </li>
            ))}
          </ul>
        </FramePanel>
      </Frame>
    </div>
  )
}

function Stat({ label, value }: { label: string, value: number }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-semibold text-2xl tabular-nums">{value.toLocaleString('zh-CN')}</dd>
    </div>
  )
}
