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
  source: z.object({ dump: z.string() }),
  counts: z.object({
    rooms: z.number(),
    users: z.number(),
    oshis: z.number(),
    messages: z.number(),
    media: z.number(),
    mediaPublicBytes: z.number(),
  }),
  stats: z.object({
    firstMessageAt: z.string().nullable(),
    lastMessageAt: z.string().nullable(),
    daysWithMessages: z.number(),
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
  lastMessageAt: z.string().optional(),
  messageCount: z.number(),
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
  /** 简体中文译文；缺失表示未翻译，界面不出现译文入口。 */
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

export const mediaEntrySchema = z.object({
  key: z.string(),
  url: z.string(),
  kind: z.enum([
    'message-image',
    'message-video',
    'message-video-thumb',
    'avatar',
    'background',
    'oshi-avatar',
    'prime-cover',
  ]),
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

export type Manifest = z.infer<typeof manifestSchema>
export type User = z.infer<typeof userSchema>
export type Oshi = z.infer<typeof oshiSchema>
export type Room = z.infer<typeof roomSchema>
export type Message = z.infer<typeof messageSchema>
export type DayIndex = z.infer<typeof daySchema>
export type MediaEntry = z.infer<typeof mediaEntrySchema>
export type MediaManifest = z.infer<typeof mediaManifestSchema>
export type MediaVariant = 'w1600' | 'w400' | 'w256' | 'video'
