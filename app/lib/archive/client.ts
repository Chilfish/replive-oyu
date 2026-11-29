import { z } from 'zod'
import {
  daySchema,
  manifestSchema,
  mediaManifestSchema,
  messageSchema,
  oshiSchema,
  roomSchema,
  userSchema,
} from './schema'
import type { DayIndex, Manifest, MediaEntry, MediaManifest, MediaVariant, Message, Oshi, Room, User } from './schema'

export interface ArchiveUrls {
  /** 数据集根，如 `https://data.example.com/archive` */
  base: string
  /** 数据集版本目录，如 `v1` */
  dataset: string
  /** 媒体根，缺省为 `${base}/media` */
  media?: string
}

export interface ArchiveCore {
  manifest: Manifest
  rooms: Room[]
  users: User[]
  oshis: Oshi[]
}

export interface RoomData {
  messages: Message[]
  days: DayIndex[]
}

function join(...parts: string[]): string {
  return parts
    .map((part, index) => (index === 0 ? part.replace(/\/+$/, '') : part.replace(/^\/+|\/+$/g, '')))
    .filter(Boolean)
    .join('/')
}

async function fetchJson<T>(url: string, schema: z.ZodType<T>, cache: RequestCache): Promise<T> {
  const response = await fetch(url, { cache })
  if (!response.ok)
    throw new Error(`${url} 返回 HTTP ${response.status}`)
  const parsed = schema.safeParse(await response.json())
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new Error(`${url} 数据结构不符：${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`)
  }
  return parsed.data
}

/**
 * 归档数据的唯一读取入口。数据在构建期不可知，全部由浏览器从 R2 直连，
 * 返回值都是校验过的对象，页面不直接 fetch。
 */
export class ArchiveClient {
  readonly base: string
  readonly dataset: string
  readonly mediaBase: string

  constructor(urls: ArchiveUrls) {
    this.base = urls.base.replace(/\/+$/, '')
    this.dataset = join(this.base, urls.dataset)
    this.mediaBase = urls.media ? urls.media.replace(/\/+$/, '') : join(this.base, 'media')
  }

  private datasetUrl(path: string): string {
    return join(this.dataset, path)
  }

  /** manifest 走网络校验版本；其余文件可命中 HTTP 缓存（R2 上是 immutable）。 */
  async loadCore(): Promise<ArchiveCore> {
    const manifest = await fetchJson(this.datasetUrl('manifest.json'), manifestSchema, 'no-cache')
    const [rooms, users, oshis] = await Promise.all([
      fetchJson(this.datasetUrl('rooms.json'), z.array(roomSchema), 'force-cache'),
      fetchJson(this.datasetUrl('users.json'), z.array(userSchema), 'force-cache'),
      fetchJson(this.datasetUrl('oshis.json'), z.array(oshiSchema), 'force-cache'),
    ])
    return { manifest, rooms, users, oshis }
  }

  async loadRoom(roomId: string): Promise<RoomData> {
    const [messages, days] = await Promise.all([
      fetchJson(this.datasetUrl(`rooms/${roomId}/messages.json`), z.array(messageSchema), 'force-cache'),
      fetchJson(this.datasetUrl(`rooms/${roomId}/days.json`), z.array(daySchema), 'force-cache'),
    ])
    return { messages, days }
  }

  async loadMedia(): Promise<MediaManifest> {
    return fetchJson(this.datasetUrl('media.json'), mediaManifestSchema, 'force-cache')
  }

  /** 原始 URL + 变体 → 公开地址。variants.path 带 `media/` 前缀，mediaBase 已含该段。 */
  mediaSrc(entry: MediaEntry | undefined, variant: MediaVariant): string | undefined {
    const path = entry?.variants?.[variant]?.path
    return path ? join(this.mediaBase, path.replace(/^media\//, '')) : undefined
  }
}

/** 按原始 URL 建立索引，客户端凭消息里的 URL 找 variants。 */
export function indexMedia(manifest: MediaManifest | null): Map<string, MediaEntry> {
  return new Map((manifest?.entries ?? []).map(entry => [entry.url, entry]))
}
