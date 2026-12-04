import type { Oshi, Room, User } from './schema'

/** 能直接放进路径的账号名；含其它字符时退回 id，避免生成需要转义的链接。 */
const SAFE_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/

function segmentOf(username: string | undefined, fallback: string): string {
  return username && SAFE_SEGMENT.test(username) ? username : fallback
}

/** 房间的 URL 段：owner 的账号名，缺失时用 id。 */
export function roomSlug(room: Room): string {
  return segmentOf(room.owner?.username, room.id)
}

export interface ArchiveSlugs {
  /** 艺人的 URL 段：其用户账号名，缺失时用 id。 */
  oshi: (oshi: Oshi) => string
  /** 房间 owner 关联艺人的 URL 段；未关联艺人时为 null。 */
  ownerOshi: (room: Room) => string | null
  /** 按 URL 段找房间；同时接受 id，旧链接不失效。 */
  findRoom: (segment: string) => Room | null
  /** 按 URL 段找艺人；同时接受 id，旧链接不失效。 */
  findOshi: (segment: string) => Oshi | null
}

/**
 * URL 段与数据 id 的映射。页面地址用账号名（`/r/240y_k`），
 * R2 对象键仍是 UUID，取数前在这里换回来。
 */
export function createArchiveSlugs(core: { rooms: Room[]; users: User[]; oshis: Oshi[] }): ArchiveSlugs {
  const slugByOshiId = new Map<string, string>()
  for (const user of core.users) {
    if (user.oshiId) slugByOshiId.set(user.oshiId, segmentOf(user.username, user.oshiId))
  }

  const oshiSlug = (oshi: Oshi) => slugByOshiId.get(oshi.id) ?? oshi.id

  return {
    oshi: oshiSlug,
    ownerOshi: (room) => {
      const oshiId = room.owner?.oshiId
      return oshiId ? (slugByOshiId.get(oshiId) ?? oshiId) : null
    },
    findRoom: (segment) => core.rooms.find((room) => roomSlug(room) === segment || room.id === segment) ?? null,
    findOshi: (segment) => core.oshis.find((oshi) => oshiSlug(oshi) === segment || oshi.id === segment) ?? null,
  }
}
