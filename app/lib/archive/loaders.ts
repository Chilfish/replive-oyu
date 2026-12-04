import type { ArchiveCore, OshiData, RoomData } from './client'
import { createArchiveClient } from './get-client'
import type { MediaManifest, Oshi, Room, Schedule } from './schema'

export interface CoreLoaderData {
  core: ArchiveCore | null
  media: MediaManifest | null
  error: string | null
}

export interface RoomLoaderData {
  room: Room | null
  data: RoomData | null
  media: MediaManifest | null
  error: string | null
}

export interface OshiLoaderData {
  oshi: Oshi | null
  detail: OshiData | null
  media: MediaManifest | null
  error: string | null
}

const CONFIG_HINT = '缺少 VITE_ARCHIVE_BASE。复制 .env.example 为 .env，填写数据集地址后重启开发服务器。'

/**
 * 归档数据不可变，一次会话内只请求一次；失败不缓存，重试会重新发起。
 * HTTP 缓存（R2 上 immutable）负责跨会话。
 */
const pending = new Map<string, Promise<unknown>>()

function memo<T>(key: string, load: () => Promise<T>): Promise<T> {
  const existing = pending.get(key) as Promise<T> | undefined
  if (existing) return existing
  const promise = load()
  promise.catch(() => pending.delete(key))
  pending.set(key, promise)
  return promise
}

export function resetArchiveCache(): void {
  pending.clear()
}

async function loadCore(): Promise<ArchiveCore> {
  const client = createArchiveClient()
  if (!client) throw new Error(CONFIG_HINT)
  return client.loadCore()
}

async function loadMedia(): Promise<MediaManifest> {
  const client = createArchiveClient()
  if (!client) throw new Error(CONFIG_HINT)
  return client.loadMedia()
}

/**
 * 日程是 v2 才有的可选文件。旧数据集或未上传时返回空数组，
 * 让时间线与媒体照常可用，不把整页拖进错误态。
 */
async function loadSchedules(): Promise<Schedule[]> {
  const client = createArchiveClient()
  if (!client) return []
  try {
    return await client.loadSchedules()
  } catch {
    return []
  }
}

/** 媒体清单只请求一次，key 带版本号以便数据集升级后重新拉取。 */
function mediaOnce(datasetVersion: string): Promise<MediaManifest> {
  return memo(`media:${datasetVersion}`, loadMedia)
}

/** 首页：房间列表、用户与媒体清单。 */
export async function coreLoader(): Promise<CoreLoaderData> {
  try {
    const core = await memo('core', loadCore)
    const media = await mediaOnce(core.manifest.datasetVersion)
    return { core, media, error: null }
  } catch (error) {
    return { core: null, media: null, error: (error as Error).message }
  }
}

/** 房间页：房间元数据、消息、日期索引与媒体清单。 */
export async function roomLoader(roomId: string): Promise<RoomLoaderData> {
  try {
    const core = await memo('core', loadCore)
    const [data, media] = await Promise.all([
      memo(`room:${roomId}`, async () => {
        const client = createArchiveClient()
        if (!client) throw new Error(CONFIG_HINT)
        return client.loadRoom(roomId)
      }),
      mediaOnce(core.manifest.datasetVersion),
    ])
    const room = core.rooms.find((item) => item.id === roomId) ?? null
    if (!room) return { room: null, data: null, media, error: `归档中没有房间 ${roomId}。` }
    return { room, data, media, error: null }
  } catch (error) {
    return { room: null, data: null, media: null, error: (error as Error).message }
  }
}

/** 艺人页：资料摘要、日程、视频与私信，媒体清单共用。 */
export async function oshiLoader(oshiId: string): Promise<OshiLoaderData> {
  try {
    const core = await memo('core', loadCore)
    const client = createArchiveClient()
    if (!client) throw new Error(CONFIG_HINT)
    const [summary, schedules, videos, prime, media] = await Promise.all([
      memo(`oshi:${oshiId}`, () => client.loadOshi(oshiId)),
      memo('schedules', loadSchedules),
      memo('videos', () => client.loadVideos()),
      memo('prime', () => client.loadPrime()),
      mediaOnce(core.manifest.datasetVersion),
    ])
    const oshi = core.oshis.find((item) => item.id === oshiId) ?? null
    if (!oshi) return { oshi: null, detail: null, media, error: `归档中没有艺人 ${oshiId}。` }
    const detail: OshiData = {
      summary,
      room: core.rooms.find((item) => item.owner?.oshiId === oshiId) ?? null,
      schedules: schedules.filter((item) => item.oshiId === oshiId),
      videos: videos.filter((item) => item.oshiId === oshiId),
      prime: prime.find((item) => item.oshiId === oshiId) ?? null,
      now: Date.now(),
    }
    return { oshi, detail, media, error: null }
  } catch (error) {
    return { oshi: null, detail: null, media: null, error: (error as Error).message }
  }
}
