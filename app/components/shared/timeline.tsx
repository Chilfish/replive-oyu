import { ja } from '@daypicker/react/locale/ja'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ArrowDownIcon, CalendarDaysIcon } from 'lucide-react'
import type { Ref } from 'react'
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '~/components/ui/button'
import { Calendar } from '~/components/ui/calendar'
import { Popover, PopoverPopup, PopoverTrigger } from '~/components/ui/popover'
import type { LightboxState, MediaLookup } from '~/lib/archive/context'
import { buildRows, dateAtRow, rowIndexOfDate, rowIndexOfMessage } from '~/lib/archive/rows'
import type { DayIndex, Message, User } from '~/lib/archive/schema'
import { relativeDateLabel, todayJst } from '~/lib/time'
import { cn } from '~/lib/utils'
import { useAppConfigStore } from '~/stores/appConfig'
import { DateSeparator, MessageRow } from './message-row'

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

const ESTIMATE_ROW = 56
const DATE_ROW = 44
/** 距底部多少像素内仍算「跟着最新」，超过才浮出回到底部的按钮。 */
const NEAR_BOTTOM = 320
const HIGHLIGHT_MS = 2400

export function Timeline({ messages, days, userOf, lookup, onOpenLightbox, ref }: TimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => buildRows(messages), [messages])
  const daySet = useMemo(() => new Set(days.map((day) => day.date)), [days])
  const [params, setParams] = useSearchParams()
  const focusId = params.get('m')
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [currentDate, setCurrentDate] = useState<string | null>(null)
  const [atBottom, setAtBottom] = useState(true)
  // 整屏开关是默认值，单条点击只覆盖自己；虚拟列表滚回来时状态还在。
  const showTranslation = useAppConfigStore((state) => state.showTranslation)
  const [translationOverrides, setTranslationOverrides] = useState<Record<string, boolean>>({})

  const toggleTranslation = useCallback(
    (messageId: string) => {
      setTranslationOverrides((prev) => ({ ...prev, [messageId]: !(prev[messageId] ?? showTranslation) }))
    },
    [showTranslation],
  )

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => (rows[index]?.kind === 'date' ? DATE_ROW : ESTIMATE_ROW),
    overscan: 12,
    getItemKey: (index) => rows[index]?.key ?? index,
  })

  /** 首帧容器可能还没有高度，scrollToIndex 会被忽略，需要等到可测量再滚。 */
  const scrollWhenReady = useCallback((target: () => void) => {
    let raf = 0
    const attempt = () => {
      const element = scrollRef.current
      if (!element || element.clientHeight === 0) {
        raf = requestAnimationFrame(attempt)
        return
      }
      target()
    }
    attempt()
    return () => cancelAnimationFrame(raf)
  }, [])

  // 没有深链时停在最新消息；带 ?m= 时交给下面的定位逻辑。
  // 不能用 ref 做一次性门控：StrictMode 会挂载两次，第一次的 cleanup 会取消排程。
  useEffect(() => {
    if (!rows.length || focusId) return
    return scrollWhenReady(() => virtualizer.scrollToIndex(rows.length - 1, { align: 'end' }))
  }, [rows.length, virtualizer, focusId, scrollWhenReady])

  // 深链 ?m=<id>：定位一次并高亮，随后把参数从地址栏摘掉，刷新不会再次跳转。
  useEffect(() => {
    if (!focusId || !rows.length) return
    const index = rowIndexOfMessage(rows, focusId)
    if (index < 0) return
    setHighlightId(focusId)
    const cleanup = scrollWhenReady(() => virtualizer.scrollToIndex(index, { align: 'center' }))
    const clear = setTimeout(() => {
      setHighlightId(null)
      setParams(
        (prev) => {
          prev.delete('m')
          return prev
        },
        { replace: true },
      )
    }, HIGHLIGHT_MS)
    return () => {
      cleanup()
      clearTimeout(clear)
    }
  }, [focusId, rows, virtualizer, scrollWhenReady, setParams])

  useImperativeHandle(
    ref,
    () => ({
      scrollToMessage(messageId) {
        const index = rowIndexOfMessage(rows, messageId)
        if (index < 0) return
        virtualizer.scrollToIndex(index, { align: 'center' })
        setHighlightId(messageId)
        setTimeout(() => setHighlightId(null), HIGHLIGHT_MS)
      },
      scrollToLatest() {
        if (rows.length) virtualizer.scrollToIndex(rows.length - 1, { align: 'end' })
      },
    }),
    [rows, virtualizer],
  )

  const items = virtualizer.getVirtualItems()
  const firstVisible = items[0]?.index ?? 0

  // 顶部日期跟着虚拟列表走，比给日期行做 sticky 更稳定（sticky 会被绝对定位裁掉）。
  useEffect(() => {
    setCurrentDate(dateAtRow(rows, firstVisible))
  }, [rows, firstVisible])

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const onScroll = () => {
      setAtBottom(element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM)
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => element.removeEventListener('scroll', onScroll)
  }, [])

  function jumpToDate(date: string) {
    const index = rowIndexOfDate(rows, date)
    if (index >= 0) virtualizer.scrollToIndex(index, { align: 'start' })
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-canvas">
      <div className="relative min-h-0 flex-1">
        <div
          className="h-full overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable]"
          data-slot="timeline-scroll"
          ref={scrollRef}
        >
          <div className="relative mx-auto w-full max-w-3xl pb-24" style={{ height: virtualizer.getTotalSize() }}>
            {items.map((item) => {
              const row = rows[item.index]
              if (!row) return null
              return (
                <div
                  className="absolute inset-x-0"
                  data-index={item.index}
                  key={row.key}
                  ref={virtualizer.measureElement}
                  style={{ transform: `translateY(${item.start}px)` }}
                >
                  {row.kind === 'date' ? (
                    <DateSeparator date={row.date} />
                  ) : (
                    <MessageRow
                      highlighted={highlightId === row.message.id}
                      lookup={lookup}
                      onOpenLightbox={onOpenLightbox}
                      onToggleTranslation={toggleTranslation}
                      row={row}
                      translationOpen={translationOverrides[row.message.id] ?? showTranslation}
                      user={userOf(row.message.senderId)}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* 顶部日期浮层：滚动时回答「这是哪一天」，不参与布局。 */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center pt-3">
          <span
            className={cn(
              'rounded-full border bg-popover/92 px-3 py-1 font-medium text-xs tabular-nums shadow-sm/5 backdrop-blur',
              'transition-opacity duration-200',
              currentDate ? 'opacity-100' : 'opacity-0',
            )}
          >
            {currentDate ? relativeDateLabel(currentDate, todayJst()) : ''}
          </span>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex items-center justify-between gap-2 px-4">
        <JumpToDate className="pointer-events-auto" days={days} daySet={daySet} onPick={jumpToDate} />

        <Button
          className={cn(
            'pointer-events-auto rounded-full shadow-lg/10 transition-[opacity,translate] duration-200',
            atBottom ? 'pointer-events-none translate-y-3 opacity-0' : 'opacity-100',
          )}
          disabled={atBottom}
          onClick={() => virtualizer.scrollToIndex(rows.length - 1, { align: 'end' })}
          size="sm"
          variant="outline"
        >
          <ArrowDownIcon aria-hidden="true" />
          最新
        </Button>
      </div>
    </div>
  )
}

function JumpToDate({
  days,
  daySet,
  onPick,
  className,
}: {
  days: DayIndex[]
  daySet: Set<string>
  onPick: (date: string) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const bounds = useMemo(() => {
    const dates = days.map((day) => day.date)
    return {
      from: dates[0] ? new Date(`${dates[0]}T00:00:00+09:00`) : undefined,
      to: dates.at(-1) ? new Date(`${dates.at(-1)}T00:00:00+09:00`) : undefined,
    }
  }, [days])

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={<Button className={cn('rounded-full shadow-lg/10', className)} size="sm" variant="outline" />}
      >
        <CalendarDaysIcon aria-hidden="true" />
        跳转日期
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
            if (!date) return
            onPick(date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }))
            setOpen(false)
          }}
          disabled={(date) => !daySet.has(date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }))}
          startMonth={bounds.from}
          timeZone="Asia/Tokyo"
        />
      </PopoverPopup>
    </Popover>
  )
}
