import type { MediaLookup } from '~/lib/archive/context'
import type { User } from '~/lib/archive/schema'
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar'
import { cn } from '~/lib/utils'

export function UserAvatar({
  user,
  lookup,
  className,
}: {
  user?: User
  lookup: MediaLookup
  className?: string
}) {
  const name = user?.displayName ?? user?.username ?? '未知'
  const image = lookup.src(lookup.entryOf(user?.avatar), 'w256') ?? user?.avatar
  return (
    <Avatar className={cn('shrink-0', className)}>
      {image && <AvatarImage alt={name} src={image} />}
      <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
    </Avatar>
  )
}

/** 消息附件：宽高来自 media.json，加载前已占位，不产生 CLS。 */
export function MediaThumb({
  src400,
  src1600,
  width,
  height,
  alt,
  className,
  onClick,
}: {
  src400?: string
  src1600?: string
  width?: number
  height?: number
  alt: string
  className?: string
  onClick?: () => void
}) {
  const src = src400 ?? src1600
  const aspectRatio = `${width ?? 4} / ${height ?? 3}`
  const inner = src
    ? (
        <img
          alt={alt}
          className="size-full object-cover"
          decoding="async"
          loading="lazy"
          src={src}
          srcSet={src400 && src1600 ? `${src400} 400w, ${src1600} 1600w` : undefined}
        />
      )
    : <span className="flex size-full items-center justify-center text-muted-foreground text-xs">媒体已失效</span>

  if (!onClick) {
    return (
      <div className={cn('overflow-hidden rounded-xl bg-muted', className)} style={{ aspectRatio }}>
        {inner}
      </div>
    )
  }

  return (
    <button
      aria-label={alt}
      className={cn('block cursor-zoom-in overflow-hidden rounded-xl bg-muted', className)}
      onClick={onClick}
      style={{ aspectRatio }}
      type="button"
    >
      {inner}
    </button>
  )
}
