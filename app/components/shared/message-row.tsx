import { CheckIcon, CopyIcon, LinkIcon, PlayIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useState } from 'react'
import type { LightboxState, MediaLookup } from '~/lib/archive/context'
import type { TimelineRowMessage } from '~/lib/archive/rows'
import type { User } from '~/lib/archive/schema'
import { jstTime, relativeDateLabel, todayJst } from '~/lib/time'
import { cn } from '~/lib/utils'
import { MediaThumb, UserAvatar } from './media'
import { MessageText } from './message-text'

export function DateSeparator({ date, className }: { date: string; className?: string }) {
  return (
    <div className={cn('flex justify-center py-3', className)}>
      <span className="rounded-full bg-canvas px-3 py-1 font-medium text-muted-foreground text-xs">
        {relativeDateLabel(date, todayJst())}
      </span>
    </div>
  )
}

interface MessageRowProps {
  row: TimelineRowMessage
  user?: User
  lookup: MediaLookup
  highlighted?: boolean
  onOpenLightbox: (state: LightboxState) => void
}

export function MessageRow({ row, user, lookup, highlighted = false, onOpenLightbox }: MessageRowProps) {
  const { message, startsBurst, startsSender } = row
  const image = lookup.entryOf(message.media?.image)
  const thumb = lookup.entryOf(message.media?.thumbnail)
  const video = lookup.entryOf(message.media?.video)

  return (
    <article
      className={cn(
        'group/msg relative flex gap-3 px-4 transition-colors duration-500',
        startsSender ? 'pt-3' : 'pt-1',
        'pb-0',
        highlighted && 'bg-warning/8',
      )}
      id={`m-${message.id}`}
    >
      <div className="w-8 shrink-0 pt-0.5">
        {startsSender && <UserAvatar className="size-8" lookup={lookup} user={user} />}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {startsBurst && (
          <div className="mb-1 flex items-baseline gap-2">
            {startsSender && (
              <span className="font-medium text-foreground text-sm">{user?.displayName ?? '未知发送者'}</span>
            )}
            <time className="text-muted-foreground text-xs tabular-nums" dateTime={message.createdAt}>
              {jstTime(message.ts)}
            </time>
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <div
            className={cn(
              'w-fit max-w-[min(100%,36rem)] rounded-xl rounded-ss-sm bg-card px-3.5 py-2 text-[15px]/[1.65] ring-1 ring-border/70',
              'transition-shadow group-hover/msg:ring-border',
            )}
          >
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
                className="relative block w-[min(100%,20rem)] overflow-hidden rounded-lg bg-muted"
                onClick={() => video && onOpenLightbox({ kind: 'video', message })}
                style={{
                  aspectRatio: `${thumb?.width ?? 16} / ${thumb?.height ?? 9}`,
                }}
                type="button"
              >
                <MediaThumb alt={`视频消息 ${jstTime(message.ts)}`} src1600={lookup.src(thumb, 'w1600')} />
                <span className="absolute inset-0 flex items-center justify-center bg-black/10">
                  <span className="flex size-11 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm">
                    <PlayIcon aria-hidden="true" className="translate-x-px" />
                  </span>
                </span>
              </button>
            )}
            {message.type === 'unknown' && <span className="text-muted-foreground text-sm">未知类型消息</span>}
          </div>

          <MessageActions messageId={message.id} text={message.text} />
        </div>
      </div>
    </article>
  )
}

/** 悬停或键盘聚焦时出现的行内操作，不占版面。 */
function MessageActions({ messageId, text }: { messageId: string; text?: string }) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-0.5 pb-0.5 opacity-0 transition-opacity',
        'group-hover/msg:opacity-100 focus-within:opacity-100 motion-reduce:transition-none',
      )}
    >
      <CopyButton getValue={() => messageLink(messageId)} icon={<LinkIcon aria-hidden="true" />} title="复制链接" />
      {text && <CopyButton getValue={() => text} icon={<CopyIcon aria-hidden="true" />} title="复制文本" />}
    </div>
  )
}

function messageLink(messageId: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('m', messageId)
  return url.toString()
}

function CopyButton({
  getValue,
  icon,
  title,
  ...props
}: {
  getValue: () => string
  icon: ReactNode
  title: string
} & Omit<ComponentProps<'button'>, 'title'>) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(getValue())
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // 剪贴板被拒绝时不提示成功，保持原图标。
    }
  }

  return (
    <button
      aria-label={copied ? '已复制' : title}
      className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg:not([class*=size-])]:size-3.5"
      onClick={copy}
      title={title}
      type="button"
      {...props}
    >
      {copied ? <CheckIcon aria-hidden="true" className="text-success" /> : icon}
    </button>
  )
}
