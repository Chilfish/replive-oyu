import type { RefObject } from 'react'
import type { TimelineHandle } from '~/components/shared/timeline'
import type { RoomData } from './client'
import type { MediaEntry, MediaManifest, MediaVariant, Message, Room } from './schema'

export interface MediaLookup {
  entryOf: (url: string | undefined) => MediaEntry | undefined
  src: (entry: MediaEntry | undefined, variant: MediaVariant) => string | undefined
  /** 变体相对路径 → 公开地址，供批量缓存使用。 */
  pathSrc: (path: string) => string
}

/** 全屏查看器只需要「哪条消息、哪种媒体」，URL 解析交给 lookup。 */
export interface LightboxState {
  kind: 'image' | 'video'
  message: Message
}

export interface RoomOutletContext {
  room: Room
  data: RoomData
  media: MediaManifest | null
  lookup: MediaLookup
  timelineRef: RefObject<TimelineHandle | null>
  openLightbox: (state: LightboxState) => void
}
