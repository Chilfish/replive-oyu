import { PlayIcon } from 'lucide-react'
import type { LightboxState, MediaLookup } from '~/lib/archive/context'
import type { User } from '~/lib/archive/schema'
import type { TimelineRowMessage } from '~/lib/archive/rows'
import { jstTime, relativeDateLabel, todayJst } from '~/lib/time'
import { MediaThumb, UserAvatar } from './media'
import { MessageText } from './message-text'

export function DateSeparator({ date }: { date: string }) {
  return (
    <div className="flex justify-center py-2">
      <span className="rounded-full bg-muted px-3 py-1 font-medium text-muted-foreground text-xs">
        {relativeDateLabel(date, todayJst())}
      </span>
    </div>
  )
}

interface MessageRowProps {
  row: TimelineRowMessage
  user?: User
  lookup: MediaLookup
  onOpenLightbox: (state: LightboxState) => void
}

export function MessageRow({ row, user, lookup, onOpenLightbox }: MessageRowProps) {
  const { message, firstOfGroup } = row
  const image = lookup.entryOf(message.media?.image)
  const thumb = lookup.entryOf(message.media?.thumbnail)
  const video = lookup.entryOf(message.media?.video)

  return (
    <article className="flex items-start gap-3 px-4 py-0.5" id={`m-${message.id}`}>
      <div className="w-9 shrink-0">
        {firstOfGroup && <UserAvatar className="size-9" lookup={lookup} user={user} />}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {firstOfGroup && (
          <div className="flex items-baseline gap-2">
            <span className="font-medium text-sm">{user?.displayName ?? '未知发送者'}</span>
            <time className="text-muted-foreground text-xs tabular-nums" dateTime={message.createdAt}>
              {jstTime(message.ts)}
            </time>
          </div>
        )}

        <div className="w-fit max-w-full rounded-2xl rounded-ss-md border bg-card px-3 py-2 text-[15px]/[1.7] shadow-xs/5">
          {message.type === 'text' && message.text && <MessageText text={message.text} />}
          {message.type === 'image' && (
            <MediaThumb
              alt={`图片消息 ${jstTime(message.ts)}`}
              className="w-[min(100%,20rem)]"
              height={image?.height}
              onClick={() => onOpenLightbox({ kind: 'image', message })}
              src1600={lookup.src(image, 'w1600')}
              src400={lookup.src(image, 'w400')}
              width={image?.width}
            />
          )}
          {message.type === 'video' && (
            <button
              aria-label="播放视频"
              className="relative block w-[min(100%,20rem)] overflow-hidden rounded-xl bg-muted"
              onClick={() => video && onOpenLightbox({ kind: 'video', message })}
              style={{ aspectRatio: `${thumb?.width ?? 16} / ${thumb?.height ?? 9}` }}
              type="button"
            >
              <MediaThumb
                alt={`视频消息 ${jstTime(message.ts)}`}
                src1600={lookup.src(thumb, 'w1600')}
              />
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex size-12 items-center justify-center rounded-full bg-foreground/70 text-background">
                  <PlayIcon aria-hidden="true" />
                </span>
              </span>
            </button>
          )}
          {message.type === 'unknown' && (
            <span className="text-muted-foreground text-sm">未知类型消息</span>
          )}
        </div>
      </div>
    </article>
  )
}
