import { useMemo } from 'react'
import type { Route } from './+types/room-media'
import { useOutletContext } from 'react-router'
import { MediaThumb } from '~/components/shared/media'
import type { RoomOutletContext } from '~/lib/archive/context'
import type { Message } from '~/lib/archive/schema'
import { jstTime } from '~/lib/time'
import { generateSEOMeta } from '~/lib/seo'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '媒体' })
}

export default function RoomMedia(_: Route.ComponentProps) {
  const { data, lookup, openLightbox } = useOutletContext<RoomOutletContext>()

  const media = useMemo(
    () => data.messages.filter((message): message is Message =>
      message.type === 'image' || message.type === 'video'),
    [data.messages],
  )

  return (
    <div className="mx-auto w-full max-w-3xl overflow-y-auto px-4 py-4">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {media.map((message) => {
          const image = lookup.entryOf(message.media?.image)
          const thumb = lookup.entryOf(message.media?.thumbnail)
          const entry = message.type === 'image' ? image : thumb
          const kind = message.type === 'image' ? 'image' : 'video'
          return (
            <li key={message.id}>
              <MediaThumb
                alt={`${kind === 'image' ? '图片' : '视频'} ${jstTime(message.ts)}`}
                className="w-full"
                height={entry?.height}
                onClick={() => openLightbox({ kind, message })}
                src1600={lookup.src(entry, 'w1600')}
                src400={lookup.src(entry, 'w400')}
                width={entry?.width}
              />
            </li>
          )
        })}
      </ul>
    </div>
  )
}
