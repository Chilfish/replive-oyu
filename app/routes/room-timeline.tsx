import { useOutletContext } from 'react-router'
import type { Route } from './+types/room-timeline'
import { Timeline } from '~/components/shared/timeline'
import type { RoomOutletContext } from '~/lib/archive/context'
import { generateSEOMeta } from '~/lib/seo'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '时间线' })
}

export default function RoomTimeline(_: Route.ComponentProps) {
  const { room, data, lookup, timelineRef, openLightbox } = useOutletContext<RoomOutletContext>()

  return (
    <Timeline
      days={data.days}
      lookup={lookup}
      messages={data.messages}
      onOpenLightbox={openLightbox}
      ref={timelineRef}
      userOf={() => room.owner}
    />
  )
}
