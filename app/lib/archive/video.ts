import { jstDate } from '~/lib/time'
import type { Video } from './schema'

export interface VideoSession {
  /** JST 日期，作为场次键。 */
  date: string
  clips: Video[]
  durationMs: number
  posterUrl?: string
  text: string
}

/**
 * 直播回放按录制日切成场次。平台把一次直播拆成多段短视频，
 * 按天聚合后既能看到「这场聊了什么」，也不会让同一天的十几张海报铺满一屏。
 */
export function groupVideosBySession(videos: Video[]): VideoSession[] {
  const map = new Map<string, Video[]>()
  for (const video of videos) {
    const date = video.publishedAt ? jstDate(Date.parse(video.publishedAt)) : '未知'
    const list = map.get(date)
    if (list) list.push(video)
    else map.set(date, [video])
  }
  return [...map.entries()]
    .map(([date, clips]) => {
      const sorted = [...clips].sort((a, b) => (a.publishedAt ?? '').localeCompare(b.publishedAt ?? ''))
      return {
        date,
        clips: sorted,
        durationMs: sorted.reduce((sum, clip) => sum + (clip.durationMs ?? 0), 0),
        posterUrl: sorted.find((clip) => clip.posterUrl)?.posterUrl,
        text: sorted
          .map((clip) => clip.subtitleText)
          .filter(Boolean)
          .join('\n\n'),
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}
