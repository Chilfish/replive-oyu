import { useVirtualizer } from '@tanstack/react-virtual'
import { ja } from '@daypicker/react/locale/ja'
import { CalendarDaysIcon, ChevronDownIcon } from 'lucide-react'
import { useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import type { Ref } from 'react'
import { useSearchParams } from 'react-router'
import type { LightboxState, MediaLookup } from '~/lib/archive/context'
import { buildRows } from '~/lib/archive/rows'
import type { DayIndex, Message, User } from '~/lib/archive/schema'
import { DateSeparator, MessageRow } from './message-row'
import { Button } from '~/components/ui/button'
import { Popover, PopoverPopup, PopoverTrigger } from '~/components/ui/popover'
import { Calendar } from '~/components/ui/calendar'

interface TimelineProps {
  messages: Message[]
  days: DayIndex[]
  userOf: (senderId: string) => User | undefined
  lookup: MediaLookup
  onOpenLightbox: (state: LightboxState) => void
  ref?: Ref<TimelineHandle>
}

export interface TimelineHandle {
  scrollToMessage: (messageId: string) => void
  scrollToLatest: () => void
}

const ESTIMATE_ROW = 68
const DATE_ROW = 44

export function Timeline({ messages, days, userOf, lookup, onOpenLightbox, ref }: TimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => buildRows(messages), [messages])
  const daySet = useMemo(() => new Set(days.map(day => day.date)), [days])
  const [params] = useSearchParams()

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: index => (rows[index]?.kind === 'date' ? DATE_ROW : ESTIMATE_ROW),
    overscan: 12,
    getItemKey: index => rows[index]?.key ?? index,
  })

  // 首屏默认停在最新消息；带 ?m= 深链时让位给消息定位。
  // 容器首帧可能没有高度，此时 scrollToIndex 会被忽略，需要等可测量后再滚。
  // 不能用 ref 做一次性门控：StrictMode 会挂载两次，第一次的 cleanup 会取消排程，
  // 门控一旦置位就再也不会重试。
  const focusId = params.get('m')
  useEffect(() => {
    if (!rows.length || focusId)
      return
    let raf = 0
    const attempt = () => {
      const element = scrollRef.current
      if (!element || element.clientHeight === 0) {
        raf = requestAnimationFrame(attempt)
        return
      }
      virtualizer.scrollToIndex(rows.length - 1, { align: 'end' })
    }
    attempt()
    return () => cancelAnimationFrame(raf)
  }, [rows.length, virtualizer, focusId])

  useImperativeHandle(ref, () => ({
    scrollToMessage(messageId) {
      const index = rows.findIndex(row => row.kind === 'message' && row.message.id === messageId)
      if (index >= 0)
        virtualizer.scrollToIndex(index, { align: 'center' })
    },
    scrollToLatest() {
      if (rows.length)
        virtualizer.scrollToIndex(rows.length - 1, { align: 'end' })
    },
  }), [rows, virtualizer])

  // 深链 ?m=<id>：消息就绪后定位一次，同样等容器可测量。
  useEffect(() => {
    if (!focusId || !rows.length)
      return
    const index = rows.findIndex(row => row.kind === 'message' && row.message.id === focusId)
    if (index < 0)
      return
    let raf = 0
    const attempt = () => {
      const element = scrollRef.current
      if (!element || element.clientHeight === 0) {
        raf = requestAnimationFrame(attempt)
        return
      }
      virtualizer.scrollToIndex(index, { align: 'center' })
    }
    attempt()
    return () => cancelAnimationFrame(raf)
  }, [focusId, rows, virtualizer])

  const items = virtualizer.getVirtualItems()

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2">
        <JumpToDate
          days={days}
          daySet={daySet}
          onPick={date => {
            const index = rows.findIndex(row => row.kind === 'date' && row.date === date)
            if (index >= 0)
              virtualizer.scrollToIndex(index, { align: 'start' })
          }}
        />
        <Button onClick={() => virtualizer.scrollToIndex(rows.length - 1, { align: 'end' })} size="sm" variant="ghost">
          最新
        </Button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]" ref={scrollRef}>
        <div className="relative mx-auto w-full max-w-3xl" style={{ height: virtualizer.getTotalSize() }}>
          {items.map((item) => {
            const row = rows[item.index]
            if (!row)
              return null
            return (
              <div
                className="absolute inset-x-0"
                data-index={item.index}
                key={row.key}
                ref={virtualizer.measureElement}
                style={{ transform: `translateY(${item.start}px)` }}
              >
                {row.kind === 'date'
                  ? <DateSeparator date={row.date} />
                  : (
                      <MessageRow
                        lookup={lookup}
                        onOpenLightbox={onOpenLightbox}
                        row={row}
                        user={userOf(row.message.senderId)}
                      />
                    )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function JumpToDate({
  days,
  daySet,
  onPick,
}: {
  days: DayIndex[]
  daySet: Set<string>
  onPick: (date: string) => void
}) {
  const bounds = useMemo(() => {
    const dates = days.map(day => day.date)
    return {
      from: dates[0] ? new Date(`${dates[0]}T00:00:00+09:00`) : undefined,
      to: dates.at(-1) ? new Date(`${dates.at(-1)}T00:00:00+09:00`) : undefined,
    }
  }, [days])

  return (
    <Popover>
      <PopoverTrigger render={<Button size="sm" variant="outline" />}>
        <CalendarDaysIcon aria-hidden="true" />
        跳转日期
        <ChevronDownIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverPopup align="start" className="w-auto">
        <Calendar
          classNames={{
            // 只有有消息的日期可选，其余做低对比降权。
            day_button: 'in-data-disabled:text-muted-foreground/40 in-data-disabled:line-through',
          }}
          endMonth={bounds.to}
          locale={ja}
          mode="single"
          onSelect={(date) => {
            if (!date)
              return
            onPick(date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }))
          }}
          disabled={date => !daySet.has(date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }))}
          startMonth={bounds.from}
          timeZone="Asia/Tokyo"
        />
      </PopoverPopup>
    </Popover>
  )
}
