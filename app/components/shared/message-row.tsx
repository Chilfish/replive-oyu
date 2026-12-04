import { CheckIcon, CopyIcon, LanguagesIcon, LinkIcon, PlayIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useState } from 'react'
import {
  ContextMenu,
  ContextMenuItem,
  ContextMenuPopup,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '~/components/ui/context-menu'
import { toastManager } from '~/components/ui/toast'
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
      <span className="rounded-full bg-card px-3 py-1 font-medium text-muted-foreground text-xs tabular-nums ring-1 ring-border/70">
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
  /** 由时间线解算：整屏开关与单条覆盖的结果。 */
  translationOpen: boolean
  onToggleTranslation: (messageId: string) => void
  onOpenLightbox: (state: LightboxState) => void
}

export function MessageRow({
  row,
  user,
  lookup,
  highlighted = false,
  translationOpen,
  onToggleTranslation,
  onOpenLightbox,
}: MessageRowProps) {
  const { message, startsBurst, startsSender } = row
  const image = lookup.entryOf(message.media?.image)
  const thumb = lookup.entryOf(message.media?.thumbnail)
  const video = lookup.entryOf(message.media?.video)
  const translation = message.translation
  // 纯媒体消息让图片自己撑满气泡：保留内边距会在图外加一圈白框。
  const mediaOnly = (message.type === 'image' || message.type === 'video') && !(translation && translationOpen)

  return (
    <ContextMenu>
      <ContextMenuTrigger
        className={cn(
          'group/msg relative flex gap-3 px-4 transition-colors duration-500',
          startsBurst ? 'pt-3' : 'pt-1',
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
                'w-fit max-w-[min(100%,36rem)] rounded-xl rounded-ss-sm bg-card text-sm/relaxed ring-1 ring-border/70',
                'transition-shadow group-hover/msg:ring-border',
                mediaOnly ? 'overflow-hidden p-0' : 'px-3.5 py-2',
              )}
            >
              {message.type === 'text' && message.text && <MessageText text={message.text} />}
              {translation && translationOpen && (
                <p
                  className="mt-2 whitespace-pre-wrap border-border/70 border-t pt-2 text-sm/relaxed text-muted-foreground [overflow-wrap:anywhere]"
                  lang="zh-CN"
                >
                  {translation}
                </p>
              )}
              {message.type === 'image' && (
                <MediaThumb
                  alt={`图片消息 ${jstTime(message.ts)}`}
                  className="w-80 max-w-full"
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
                  className="relative block w-80 max-w-full overflow-hidden bg-muted"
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

            {/*
              指针设备才出现：hover / 键盘聚焦时淡入，截图里不会凭空多出一排按钮。
              触屏没有 hover，操作走长按菜单（ContextMenu 自带 500ms 长按）。
            */}
            <div
              className={cn(
                'hidden shrink-0 items-center gap-0.5 pb-0.5 opacity-0 transition-opacity pointer-fine:flex',
                'group-hover/msg:opacity-100 focus-within:opacity-100 motion-reduce:transition-none',
              )}
            >
              {translation && (
                <ToolbarButton
                  expanded={translationOpen}
                  icon={<LanguagesIcon aria-hidden="true" />}
                  label={translationOpen ? '收起译文' : '译文'}
                  onClick={() => onToggleTranslation(message.id)}
                  subdued={!translationOpen}
                />
              )}
              <ToolbarButton
                icon={<LinkIcon aria-hidden="true" />}
                label="复制链接"
                onClick={() => copyText(messageLink(message.id), '已复制消息链接')}
              />
              {message.text && (
                <ToolbarButton
                  icon={<CopyIcon aria-hidden="true" />}
                  label="复制文本"
                  onClick={() => copyText(message.text ?? '', '已复制消息')}
                />
              )}
            </div>
          </div>
        </div>
      </ContextMenuTrigger>

      <ContextMenuPopup>
        {message.text && (
          <ContextMenuItem onClick={() => copyText(message.text ?? '', '已复制消息')}>
            <CopyIcon aria-hidden="true" />
            复制文本
          </ContextMenuItem>
        )}
        <ContextMenuItem onClick={() => copyText(messageLink(message.id), '已复制消息链接')}>
          <LinkIcon aria-hidden="true" />
          复制链接
        </ContextMenuItem>
        {translation && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onClick={() => onToggleTranslation(message.id)}>
              <LanguagesIcon aria-hidden="true" />
              {translationOpen ? '收起译文' : '显示译文'}
            </ContextMenuItem>
          </>
        )}
      </ContextMenuPopup>
    </ContextMenu>
  )
}

async function copyText(value: string, message: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value)
    toastManager.add({ title: message, timeout: 1600 })
  } catch {
    toastManager.add({ title: '复制失败，请检查浏览器剪贴板权限', type: 'error', timeout: 3200 })
  }
}

function messageLink(messageId: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('m', messageId)
  return url.toString()
}

/** 行内操作按钮：图标 + 悬停时展开的文字，保留可读的 title 供读屏与长按提示。 */
function ToolbarButton({
  icon,
  label,
  expanded,
  subdued = false,
  onClick,
}: {
  icon: ReactNode
  label: string
  expanded?: boolean
  subdued?: boolean
  onClick: () => void
} & Omit<ComponentProps<'button'>, 'title'>) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      aria-expanded={expanded}
      aria-label={copied ? '已复制' : label}
      className={cn(
        'flex size-7 cursor-pointer items-center justify-center rounded-md outline-none transition-colors',
        'hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
        subdued ? 'text-muted-foreground hover:text-foreground' : 'text-foreground',
        '[&_svg:not([class*=size-])]:size-3.5',
      )}
      onClick={() => {
        onClick()
        if (label.startsWith('复制')) {
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        }
      }}
      title={label}
      type="button"
    >
      {copied ? <CheckIcon aria-hidden="true" className="text-success" /> : icon}
    </button>
  )
}
