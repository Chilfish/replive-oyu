import { Dialog, DialogPopup } from '~/components/ui/dialog'
import type { LightboxState, MediaLookup } from '~/lib/archive/context'
import { dateShort } from '~/lib/time'

interface MediaLightboxProps {
  state: LightboxState | null
  lookup: MediaLookup
  onClose: () => void
}

/** 全屏媒体查看器：图片走 1600w，视频按需加载 720p。 */
export function MediaLightbox({ state, lookup, onClose }: MediaLightboxProps) {
  const message = state?.message
  const image = message?.media?.image ? lookup.entryOf(message.media.image) : undefined
  const video = message?.media?.video ? lookup.entryOf(message.media.video) : undefined
  const imageSrc = state?.kind === 'image' ? lookup.src(image, 'w1600') ?? lookup.src(image, 'w400') : undefined
  const videoSrc = state?.kind === 'video' ? lookup.src(video, 'video') : undefined
  const alt = message ? `图片消息 ${dateShort(message.date)}` : '媒体'

  return (
    <Dialog onOpenChange={value => !value && onClose()} open={Boolean(state)}>
      <DialogPopup
        bottomStickOnMobile={false}
        className="max-w-none border-border bg-background shadow-lg/5 before:hidden"
        showCloseButton
      >
        <div className="flex w-[min(92vw,64rem)] items-center justify-center">
          {imageSrc && (
            <img
              alt={alt}
              className="max-h-[85svh] w-auto max-w-full rounded-lg object-contain"
              decoding="async"
              src={imageSrc}
            />
          )}
          {state?.kind === 'image' && !imageSrc && (
            <p className="rounded-lg bg-background px-4 py-6 text-muted-foreground text-sm">原始图片已失效</p>
          )}
          {videoSrc && (
            // 归档素材没有字幕文件，源数据未提供。
            // biome-ignore lint/a11y/useMediaCaption: 归档素材无字幕轨
            <video
              aria-label={message ? `视频消息 ${dateShort(message.date)}` : '视频'}
              autoPlay
              className="max-h-[85svh] w-full rounded-lg bg-black"
              controls
              playsInline
              preload="metadata"
              src={videoSrc}
            />
          )}
          {state?.kind === 'video' && !videoSrc && (
            <p className="rounded-lg bg-background px-4 py-6 text-muted-foreground text-sm">原始视频已失效</p>
          )}
        </div>
      </DialogPopup>
    </Dialog>
  )
}
