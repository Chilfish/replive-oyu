import { describe, expect, it } from 'vitest'
import type { Video } from './schema'
import { groupVideosBySession } from './video'

function video(id: string, publishedAt: string, durationMs: number, subtitleText?: string): Video {
  return { id, oshiId: 'o', publishedAt, durationMs, subtitleText }
}

describe('groupVideosBySession', () => {
  it('groupVideosBySession_sameJstDay_joinsIntoOneSession', () => {
    const sessions = groupVideosBySession([
      video('a', '2026-09-11T10:09:00.000Z', 60_000, '第一段'),
      video('b', '2026-09-11T10:12:00.000Z', 120_000, '第二段'),
    ])
    expect(sessions).toHaveLength(1)
    expect(sessions[0]?.clips.map((clip) => clip.id)).toEqual(['a', 'b'])
    expect(sessions[0]?.durationMs).toBe(180_000)
  })

  it('groupVideosBySession_utcLateEvening_staysOnJstDate', () => {
    // 2026-09-10T15:30Z = JST 9月11日 00:30，不能落到 9月10日
    const sessions = groupVideosBySession([video('a', '2026-09-10T15:30:00.000Z', 60_000)])
    expect(sessions[0]?.date).toBe('2026-09-11')
  })

  it('groupVideosBySession_multipleDays_sortsNewestFirst', () => {
    const sessions = groupVideosBySession([
      video('a', '2026-04-17T13:23:00.000Z', 60_000),
      video('b', '2026-09-11T10:09:00.000Z', 60_000),
    ])
    expect(sessions.map((session) => session.date)).toEqual(['2026-09-11', '2026-04-17'])
  })

  it('groupVideosBySession_clipsOutOfOrder_sortsByPublishedAtAndJoinsText', () => {
    const sessions = groupVideosBySession([
      video('late', '2026-04-27T06:35:00.000Z', 60_000, '后'),
      video('early', '2026-04-27T06:21:00.000Z', 60_000, '前'),
    ])
    expect(sessions[0]?.clips.map((clip) => clip.id)).toEqual(['early', 'late'])
    expect(sessions[0]?.text).toBe('前\n\n后')
  })

  it('groupVideosBySession_missingPublishedAt_groupsUnderUnknown', () => {
    const sessions = groupVideosBySession([{ id: 'x', oshiId: 'o' }])
    expect(sessions[0]?.date).toBe('未知')
  })
})
