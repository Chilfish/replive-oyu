import { ImageOffIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useOutletContext } from 'react-router'
import { CacheImagesCard } from '~/components/shared/cache-images'
import { MediaThumb } from '~/components/shared/media'
import type { RoomOutletContext } from '~/lib/archive/context'
import type { Message } from '~/lib/archive/schema'
import { generateSEOMeta } from '~/lib/seo'
import { dateShort, jstTime } from '~/lib/time'
import type { Route } from './+types/room-media'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '媒体' })
}

export default function RoomMedia(_: Route.ComponentProps) {
  const { data, media: manifest, lookup, openLightbox } = useOutletContext<RoomOutletContext>()

  const media = useMemo(
    () => data.messages.filter((message): message is Message => message.type === 'image' || message.type === 'video'),
    [data.messages],
  )

  if (!media.length) return <EmptyMedia />

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading font-semibold text-lg">媒体</h1>
            <p className="text-muted-foreground text-sm tabular-nums">
              {`${media.filter((item) => item.type === 'image').length} 张图片 · ${media.filter((item) => item.type === 'video').length} 个视频`}
            </p>
          </div>
          <CacheImagesCard lookup={lookup} manifest={manifest} />
        </div>

        <ul className="columns-2 gap-2.5 sm:columns-3 lg:columns-4">
          {media.map((message) => {
            const image = lookup.entryOf(message.media?.image)
            const thumb = lookup.entryOf(message.media?.thumbnail)
            const entry = message.type === 'image' ? image : thumb
            const kind = message.type === 'image' ? 'image' : 'video'
            return (
              <li className="mb-2.5 break-inside-avoid" key={message.id}>
                <figure className="group relative overflow-hidden rounded-xl bg-muted ring-1 ring-border/60">
                  <MediaThumb
                    alt={`${kind === 'image' ? '图片' : '视频'} ${dateShort(message.date)} ${jstTime(message.ts)}`}
                    className="w-full rounded-none"
                    height={entry?.height}
                    onClick={() => openLightbox({ kind, message })}
                    src1600={lookup.src(entry, 'w1600')}
                    src400={lookup.src(entry, 'w400')}
                    width={entry?.width}
                  />
                  <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/55 to-transparent px-2.5 pt-6 pb-2 text-white text-xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    <time className="tabular-nums" dateTime={message.createdAt}>
                      {dateShort(message.date)}
                    </time>
                    <span className="tabular-nums">{jstTime(message.ts)}</span>
                  </figcaption>
                </figure>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

function EmptyMedia() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-20 text-center">
      <ImageOffIcon aria-hidden="true" className="size-8 text-muted-foreground" />
      <p className="font-medium text-sm">这个房间没有图片或视频</p>
      <p className="text-muted-foreground text-sm">时间线里只有文本消息。</p>
    </div>
  )
}
