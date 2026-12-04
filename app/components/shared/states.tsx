import { AlertTriangle } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '~/components/ui/empty'
import { Skeleton } from '~/components/ui/skeleton'

export function LoadError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Empty className="min-h-svh">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <AlertTriangle />
        </EmptyMedia>
        <EmptyTitle>归档数据加载失败</EmptyTitle>
        <EmptyDescription>{message}</EmptyDescription>
      </EmptyHeader>
      {onRetry && (
        <EmptyContent>
          <Button onClick={onRetry} variant="outline">
            重试
          </Button>
        </EmptyContent>
      )}
    </Empty>
  )
}

// 骨架屏的占位行固定生成，无业务 id，用位置作 key 是唯一稳定选择。
const SKELETON_ROWS = Array.from({ length: 8 }, (_, index) => ({
  id: `skeleton-${index}`,
  tall: index % 2 === 0,
}))

export function TimelineSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      {SKELETON_ROWS.map((row) => (
        <div className="flex items-start gap-3" key={row.id}>
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className={row.tall ? 'h-24 w-5/6' : 'h-16 w-2/3'} />
          </div>
        </div>
      ))}
    </div>
  )
}
