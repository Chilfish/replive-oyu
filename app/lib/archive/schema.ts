import { z } from 'zod'

const variantSchema = z.object({ path: z.string(), bytes: z.number() })

const mediaVariantsSchema = z
  .object({
    w1600: variantSchema.optional(),
    w400: variantSchema.optional(),
    w256: variantSchema.optional(),
    video: variantSchema.optional(),
  })
  .optional()

export const manifestSchema = z.object({
  datasetVersion: z.string(),
  generatedAt: z.string(),
  source: z.object({ dump: z.string(), dumpFinishedAt: z.string().optional() }),
  counts: z.object({
    rooms: z.number(),
    users: z.number(),
    oshis: z.number(),
    messages: z.number(),
    schedules: z.number().optional(),
    videos: z.number().optional(),
    primeMessages: z.number().optional(),
    media: z.number(),
    mediaPublicBytes: z.number(),
  }),
  stats: z.object({
    firstMessageAt: z.string().nullable(),
    lastMessageAt: z.string().nullable(),
    daysWithMessages: z.number(),
    longestStreak: z.number().optional(),
  }),
})

export const userSchema = z.object({
  id: z.string(),
  username: z.string().optional(),
  displayName: z.string().optional(),
  avatar: z.string().optional(),
  bio: z.string().optional(),
  background: z.string().optional(),
  icon: z.string().optional(),
  createdAt: z.string().optional(),
  followerCount: z.number().optional(),
  fanName: z.string().optional(),
  oshiId: z.string().optional(),
  profileUrl: z.string().optional(),
  oshiUrl: z.string().optional(),
})

export const oshiSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  avatar: z.string().optional(),
  userId: z.string().optional(),
  profileUrl: z.string().optional(),
  createdAt: z.string().optional(),
})

export const roomSchema = z.object({
  id: z.string(),
  ownerUserId: z.string(),
  owner: userSchema.optional(),
  fanCount: z.number().optional(),
  createdAt: z.string().optional(),
  lastMessageAt: z.string().optional(),
  messageCount: z.number(),
  firstMessageAt: z.string().optional(),
  firstMessageDate: z.string().optional(),
  lastMessageDate: z.string().optional(),
  daysWithMessages: z.number().optional(),
  mediaCount: z.object({ images: z.number(), videos: z.number() }).optional(),
})

export const messageSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  senderId: z.string(),
  type: z.enum(['text', 'image', 'video', 'unknown']),
  text: z.string().optional(),
  translation: z.string().optional(),
  createdAt: z.string(),
  date: z.string(),
  ts: z.number(),
  media: z
    .object({
      image: z.string().optional(),
      video: z.string().optional(),
      thumbnail: z.string().optional(),
    })
    .optional(),
})

export const daySchema = z.object({ date: z.string(), index: z.number() })

const mediaKindSchema = z.enum([
  'message-image',
  'message-video',
  'message-video-thumb',
  'avatar',
  'background',
  'oshi-avatar',
  'prime-cover',
  'schedule-cover',
  'video-poster',
])

export const mediaEntrySchema = z.object({
  key: z.string(),
  url: z.string(),
  kind: mediaKindSchema,
  ref: z.string(),
  master: z.string(),
  variants: mediaVariantsSchema,
  publicBytes: z.number(),
  width: z.number().optional(),
  height: z.number().optional(),
})

export const mediaManifestSchema = z.object({
  total: z.number(),
  publicBytes: z.number(),
  entries: z.array(mediaEntrySchema),
})

/** 日程 `type` 是原始整数，映射表在前端；未识别的按「其他」展示。 */
export const scheduleSchema = z.object({
  id: z.string(),
  oshiId: z.string(),
  type: z.number(),
  title: z.string().optional(),
  platform: z.string().optional(),
  note: z.string().optional(),
  coverUrl: z.string().optional(),
  startAt: z.string(),
  endAt: z.string().optional(),
  estimated: z.boolean().optional(),
})

export const videoSchema = z.object({
  id: z.string(),
  oshiId: z.string(),
  publishedAt: z.string().optional(),
  durationMs: z.number().optional(),
  shareUrl: z.string().optional(),
  posterUrl: z.string().optional(),
  subtitleUrl: z.string().optional(),
  subtitleText: z.string().optional(),
})

export const primeBucketSchema = z.object({
  oshiId: z.string(),
  messages: z.array(messageSchema),
})

export const oshiSummarySchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  avatar: z.string().optional(),
  userId: z.string().optional(),
  profileUrl: z.string().optional(),
  createdAt: z.string().optional(),
  user: userSchema.optional(),
  counts: z.object({
    schedules: z.number(),
    upcomingSchedules: z.number(),
    scheduleDays: z.number(),
    videos: z.number(),
    primeMessages: z.number(),
  }),
})

export type Manifest = z.infer<typeof manifestSchema>
export type User = z.infer<typeof userSchema>
export type Oshi = z.infer<typeof oshiSchema>
export type Room = z.infer<typeof roomSchema>
export type Message = z.infer<typeof messageSchema>
export type DayIndex = z.infer<typeof daySchema>
export type MediaEntry = z.infer<typeof mediaEntrySchema>
export type MediaManifest = z.infer<typeof mediaManifestSchema>
export type Schedule = z.infer<typeof scheduleSchema>
export type Video = z.infer<typeof videoSchema>
export type PrimeBucket = z.infer<typeof primeBucketSchema>
export type OshiSummary = z.infer<typeof oshiSummarySchema>
export type MediaVariant = 'w1600' | 'w400' | 'w256' | 'video'
