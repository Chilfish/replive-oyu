import { ja } from '@daypicker/react/locale/ja'
import { useMemo } from 'react'
import { Calendar } from '~/components/ui/calendar'
import { Dialog, DialogDescription, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '~/components/ui/dialog'
import type { DayIndex } from '~/lib/archive/schema'

/** 日期跳转：只列出有消息的日期，选中即跳到该日的第一条。 */
export function DateJumpDialog({
  days,
  open,
  onOpenChange,
  onPick,
}: {
  days: DayIndex[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (date: string) => void
}) {
  const { from, to, available } = useMemo(() => {
    const dates = days.map((day) => day.date)
    return {
      from: dates[0] ? new Date(`${dates[0]}T00:00:00+09:00`) : undefined,
      to: dates.at(-1) ? new Date(`${dates.at(-1)}T00:00:00+09:00`) : undefined,
      available: new Set(dates),
    }
  }, [days])

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup className="w-fit">
        <DialogHeader>
          <DialogTitle>跳转日期</DialogTitle>
          <DialogDescription>只列出有消息的日期</DialogDescription>
        </DialogHeader>
        <DialogPanel className="px-6 pb-6">
          <Calendar
            classNames={{
              // 只有有消息的日期可选，其余做低对比降权。
              day_button: 'in-data-disabled:text-muted-foreground/40 in-data-disabled:line-through',
            }}
            disabled={(date) => !available.has(date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }))}
            endMonth={to}
            locale={ja}
            mode="single"
            onSelect={(date) => {
              if (!date) return
              onPick(date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }))
              onOpenChange(false)
            }}
            startMonth={from}
            timeZone="Asia/Tokyo"
          />
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  )
}
