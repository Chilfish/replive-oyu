import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { useCallback, useEffect } from 'react'
import { Dialog, DialogPopup } from '~/components/ui/dialog'
import type { LightboxState, MediaLookup } from '~/lib/archive/context'
import type { Message } from '~/lib/archive/schema'
import { dateShort, jstTime } from '~/lib/time'
import { cn } from '~/lib/utils'

interface MediaLightboxProps {
  state: LightboxState | null
  lookup: MediaLookup
  /** 同一房间内按时间排列的媒体消息，用于左右切换。 */
  messages?: Message[]
  onNavigate: (message: Message) => void
  onClose: () => void
}

/** 全屏媒体查看器：图片走 1600w，视频按需加载 720p，方向键切换同一房间的媒体。 */
export function MediaLightbox({ state, lookup, messages = [], onNavigate, onClose }: MediaLightboxProps) {
  const message = state?.message
  const image = message?.media?.image ? lookup.entryOf(message.media.image) : undefined
  const video = message?.media?.video ? lookup.entryOf(message.media.video) : undefined
  const imageSrc = state?.kind === 'image' ? (lookup.src(image, 'w1600') ?? lookup.src(image, 'w400')) : undefined
  const videoSrc = state?.kind === 'video' ? lookup.src(video, 'video') : undefined
  const alt = message ? `图片消息 ${dateShort(message.date)}` : '媒体'

  const index = message ? messages.findIndex((item) => item.id === message.id) : -1
  const previous = index > 0 ? messages[index - 1] : undefined
  const next = index >= 0 && index < messages.length - 1 ? messages[index + 1] : undefined

  const go = useCallback(
    (target?: Message) => {
      if (target) onNavigate(target)
    },
    [onNavigate],
  )

  useEffect(() => {
    if (!state) return
    function onKeydown(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft') go(previous)
      else if (event.key === 'ArrowRight') go(next)
    }
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  }, [state, previous, next, go])

  return (
    <Dialog onOpenChange={(value) => !value && onClose()} open={Boolean(state)}>
      <DialogPopup
        bottomStickOnMobile={false}
        className="w-fit max-w-[min(94vw,72rem)] overflow-hidden border-border/60 bg-background shadow-lg/5 before:hidden"
        closeProps={{ className: 'absolute end-2 top-2 bg-background/85 backdrop-blur-sm hover:bg-background' }}
        showCloseButton
      >
        <div className="relative flex items-center justify-center">
          {imageSrc && (
            <img
              alt={alt}
              className="block max-h-[86svh] max-w-[min(94vw,72rem)] object-contain"
              decoding="async"
              src={imageSrc}
            />
          )}
          {state?.kind === 'image' && !imageSrc && (
            <p className="bg-background px-4 py-6 text-muted-foreground text-sm">原始图片已失效</p>
          )}
          {videoSrc && (
            // 归档素材没有字幕文件，源数据未提供。
            // biome-ignore lint/a11y/useMediaCaption: 归档素材无字幕轨
            <video
              aria-label={message ? `视频消息 ${dateShort(message.date)}` : '视频'}
              autoPlay
              className="block max-h-[86svh] w-full max-w-[min(94vw,72rem)] bg-black"
              controls
              playsInline
              preload="metadata"
              src={videoSrc}
            />
          )}
          {state?.kind === 'video' && !videoSrc && (
            <p className="bg-background px-4 py-6 text-muted-foreground text-sm">原始视频已失效</p>
          )}

          {messages.length > 1 && (
            <>
              <NavButton aria-label="上一张" className="start-3" disabled={!previous} onClick={() => go(previous)}>
                <ChevronLeftIcon aria-hidden="true" />
              </NavButton>
              <NavButton aria-label="下一张" className="end-3" disabled={!next} onClick={() => go(next)}>
                <ChevronRightIcon aria-hidden="true" />
              </NavButton>
            </>
          )}
        </div>

        {message && (
          <p className="flex items-center justify-center gap-2 border-t px-4 py-2 text-muted-foreground text-xs tabular-nums">
            <time dateTime={message.createdAt}>
              {dateShort(message.date)} {jstTime(message.ts)}
            </time>
            {index >= 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {index + 1} / {messages.length}
                </span>
              </>
            )}
          </p>
        )}
      </DialogPopup>
    </Dialog>
  )
}

function NavButton({ className, children, ...props }: ComponentProps<'button'>) {
  return (
    <button
      className={cn(
        'absolute top-1/2 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border bg-background/90 text-foreground shadow-sm backdrop-blur outline-none transition-opacity hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-0',
        '[&_svg:not([class*=size-])]:size-5',
        className,
      )}
      type="button"
      {...props}
    >
      {children}
    </button>
  )
}
