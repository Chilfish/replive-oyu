import type { RefObject } from 'react'
import type { RoomData } from './client'
import type { MediaEntry, MediaVariant, Message, Room } from './schema'
import type { TimelineHandle } from '~/components/shared/timeline'

export interface MediaLookup {
  entryOf: (url: string | undefined) => MediaEntry | undefined
  src: (entry: MediaEntry | undefined, variant: MediaVariant) => string | undefined
}

/** 全屏查看器只需要「哪条消息、哪种媒体」，URL 解析交给 lookup。 */
export interface LightboxState {
  kind: 'image' | 'video'
  message: Message
}

export interface RoomOutletContext {
  room: Room
  data: RoomData
  lookup: MediaLookup
  timelineRef: RefObject<TimelineHandle | null>
  openLightbox: (state: LightboxState) => void
}
