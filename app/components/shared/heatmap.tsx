import { useMemo } from 'react'
import type { DateCount } from '~/lib/archive/stats'
import { buildHeatmap } from '~/lib/archive/stats'
import { dateShort } from '~/lib/time'
import { cn } from '~/lib/utils'

const CELL = 11
const GAP = 3
const LEVELS = 5

/** 列=周、行=星期的年度活跃图；宽度不够时自身横向滚动。 */
export function Heatmap({ byDate }: { byDate: DateCount[] }) {
  const { weeks, months } = useMemo(() => buildHeatmap(byDate), [byDate])
  const max = useMemo(() => Math.max(1, ...byDate.map((item) => item.count)), [byDate])

  if (!weeks.length) return <p className="text-muted-foreground text-sm">还没有消息。</p>

  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <div className="w-max">
        <div
          className="mb-1 flex gap-(--heatmap-gap) ps-7"
          style={{
            ['--heatmap-cell' as string]: `${CELL}px`,
            ['--heatmap-gap' as string]: `${GAP}px`,
          }}
        >
          {months.map((month, index) => {
            const next = months[index + 1]
            const span = (next?.column ?? weeks.length) - month.column
            // 相邻月份至少隔一列才放标签，否则会挤在一起。
            if (span < 2) return null
            return (
              <span
                className="text-muted-foreground text-xs"
                key={month.month}
                style={{ width: span * (CELL + GAP) - GAP, flexShrink: 0 }}
              >
                {month.label}
              </span>
            )
          })}
        </div>

        <div className="flex gap-(--heatmap-gap)" style={{ ['--heatmap-gap' as string]: `${GAP}px` }}>
          <div className="flex w-6 shrink-0 flex-col justify-between py-0 text-[10px] text-muted-foreground">
            {['一', '三', '五'].map((label) => (
              <span
                className="h-(--heatmap-cell) leading-(--heatmap-cell)"
                key={label}
                style={{ ['--heatmap-cell' as string]: `${CELL}px` }}
              >
                {label}
              </span>
            ))}
          </div>

          {weeks.map((week) => (
            <div
              className="flex flex-col gap-(--heatmap-gap)"
              key={week.start}
              style={{ ['--heatmap-gap' as string]: `${GAP}px` }}
            >
              {week.cells.map((cell, index) =>
                cell ? (
                  <span
                    className={cn(
                      'size-(--heatmap-cell) rounded-[2px] ring-1 ring-inset ring-black/4 dark:ring-white/6',
                      levelClass(level(cell.count, max)),
                    )}
                    key={cell.date}
                    style={{ ['--heatmap-cell' as string]: `${CELL}px` }}
                    title={`${dateShort(cell.date)} · ${cell.count} 条`}
                  />
                ) : (
                  <span
                    className="size-(--heatmap-cell)"
                    key={`${week.start}-${index}`}
                    style={{ ['--heatmap-cell' as string]: `${CELL}px` }}
                  />
                ),
              )}
            </div>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-end gap-1.5 text-muted-foreground text-xs">
          <span>少</span>
          {Array.from({ length: LEVELS }, (_, index) => (
            <span className={cn('size-2.5 rounded-[2px]', levelClass(index))} key={index} />
          ))}
          <span>多</span>
        </div>
      </div>
    </div>
  )
}

/** 0 条与 1 条要能区分，先把非零值抬到 1..4 再分档。 */
function level(count: number, max: number): number {
  if (count <= 0) return 0
  return Math.min(LEVELS - 1, 1 + Math.floor((count / max) * (LEVELS - 1)))
}

function levelClass(value: number): string {
  switch (value) {
    case 1:
      return 'bg-foreground/12'
    case 2:
      return 'bg-foreground/28'
    case 3:
      return 'bg-foreground/48'
    case 4:
      return 'bg-foreground/70'
    default:
      return 'bg-muted'
  }
}
