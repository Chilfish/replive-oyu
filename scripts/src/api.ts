/** 把 protobuf wire 树映射成业务对象，并提供各接口的封装 */

import * as fs from "node:fs";
import * as path from "node:path";
import { call, type AuthContext, type CallResult } from "./connect";
import { decodeWire, type WireNode } from "./wire";
import { ProtoWriter } from "./protowriter";

// ---------------------------------------------------------------- wire 取值工具

export function sub(node: WireNode | null | undefined, field: number): WireNode | null {
  const f = node?.fields.find((x) => x.field === field && typeof x.value === "object" && x.value !== null && "fields" in x.value);
  return f ? (f.value as WireNode) : null;
}

export function rep(node: WireNode | null | undefined, field: number): WireNode[] {
  return (node?.fields ?? [])
    .filter((x) => x.field === field && typeof x.value === "object" && x.value !== null && "fields" in x.value)
    .map((x) => x.value as WireNode);
}

export function str(node: WireNode | null | undefined, field: number): string | undefined {
  const f = node?.fields.find((x) => x.field === field && typeof x.value === "string");
  return f ? (f.value as string) : undefined;
}

export function bytes(node: WireNode | null | undefined, field: number): Uint8Array | undefined {
  const f = node?.fields.find((x) => x.field === field && x.value instanceof Uint8Array);
  return f ? (f.value as Uint8Array) : undefined;
}

export function int(node: WireNode | null | undefined, field: number): number | undefined {
  const f = node?.fields.find((x) => x.field === field && x.wire === 0);
  return f ? Number(f.value) : undefined;
}

/** Timestamp {1: 秒, 2: 纳秒} -> ISO 字符串 */
export function ts(node: WireNode | null | undefined, field: number): string | undefined {
  const t = sub(node, field);
  if (!t) return undefined;
  const sec = int(t, 1);
  if (sec == null) return undefined;
  const nano = int(t, 2) ?? 0;
  return new Date(sec * 1000 + Math.floor(nano / 1e6)).toISOString();
}

export function iso(sec?: number): string | undefined {
  return sec == null ? undefined : new Date(sec * 1000).toISOString();
}

// ---------------------------------------------------------------- 业务对象

export interface User {
  id: string;
  username?: string;
  displayName?: string;
  avatar?: string;
  bio?: string;
  background?: string;
  icon?: string;
  createdAt?: string;
  followerCount?: number;
  fanName?: string;
  oshiId?: string;
}

export interface UserProfile extends User {
  profileUrl?: string;
  oshiUrl?: string;
}

export interface Oshi {
  id: string;
  name?: string;
  avatar?: string;
  user?: User;
  profileUrl?: string;
  createdAt?: string;
}

export interface ChatRoom {
  ownerUserId: string;
  roomId: string;
  owner?: User;
  fanCount?: number;
  lastMessageAt?: string;
  createdAt?: string;
}

export interface PrimeChatRoom {
  oshiId: string;
  memberUserId: string;
  oshiUser?: User;
  memberUser?: User;
  planType?: number;
  coverUrl?: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  sender?: User;
  type: "text" | "image" | "video" | "unknown";
  text?: string;
  imageUrl?: string;
  videoUrl?: string;
  videoThumbnailUrl?: string;
  createdAt?: string;
}

export interface Video {
  id: string;
  userId: string;
  mp4Url?: string;
  posterUrl?: string;
  gifUrl?: string;
  subtitleUrl?: string;
  durationMs?: number;
  publishedAt?: string;
  shareUrl?: string;
  createdAt?: string;
}

export interface Schedule {
  id: string;
  oshiId: string;
  scheduleId: string;
  type?: number;
  title?: string;
  platform?: string;
  note?: string;
  coverUrl?: string;
  startAt?: string;
  endAt?: string;
  creator?: User;
}

// ---------------------------------------------------------------- 映射

export function mapUser(n: WireNode | null | undefined): User | undefined {
  if (!n) return undefined;
  return {
    id: str(n, 1) ?? "",
    username: str(n, 2),
    displayName: str(n, 3),
    avatar: str(n, 4),
    bio: str(n, 12),
    background: str(n, 13) ?? str(n, 18),
    icon: str(n, 15),
    createdAt: ts(n, 16),
    followerCount: int(n, 17),
    fanName: str(n, 21),
    oshiId: str(n, 22),
  };
}

export function mapProfile(n: WireNode | null | undefined): UserProfile | undefined {
  if (!n) return undefined;
  return {
    id: str(n, 1) ?? "",
    username: str(n, 2),
    displayName: str(n, 3),
    avatar: str(n, 4),
    bio: str(n, 5),
    followerCount: int(n, 7),
    background: str(n, 20) ?? str(n, 29),
    icon: str(n, 25),
    createdAt: ts(n, 27),
    profileUrl: str(n, 30),
    oshiUrl: str(n, 32),
    oshiId: str(n, 33),
  };
}

export function mapOshi(n: WireNode | null | undefined): Oshi | undefined {
  if (!n) return undefined;
  return {
    id: str(n, 1) ?? "",
    name: str(n, 2),
    avatar: str(n, 4),
    user: mapUser(sub(n, 5)),
    profileUrl: str(n, 8) ?? str(n, 12),
    createdAt: ts(n, 100),
  };
}

export function mapChatRoom(n: WireNode | null | undefined): ChatRoom | undefined {
  if (!n) return undefined;
  return {
    ownerUserId: str(n, 1) ?? "",
    roomId: str(n, 2) ?? "",
    owner: mapUser(sub(n, 3)),
    fanCount: int(n, 6),
    lastMessageAt: ts(n, 101),
    createdAt: ts(n, 100),
  };
}

export function mapPrimeRoom(n: WireNode | null | undefined): PrimeChatRoom | undefined {
  if (!n) return undefined;
  return {
    oshiId: str(n, 1) ?? "",
    memberUserId: str(n, 2) ?? "",
    oshiUser: mapUser(sub(n, 3)),
    memberUser: mapUser(sub(n, 4)),
    planType: int(n, 5),
    coverUrl: str(n, 8),
  };
}

export function mapChatMessage(n: WireNode): ChatMessage {
  const typeCode = int(n, 5);
  const type: ChatMessage["type"] = typeCode === 1 ? "text" : typeCode === 2 ? "image" : typeCode === 3 ? "video" : "unknown";
  return {
    id: str(n, 3) ?? "",
    roomId: str(n, 2) ?? "",
    senderId: str(n, 1) ?? "",
    sender: mapUser(sub(n, 4)),
    type,
    text: str(n, 6),
    imageUrl: str(n, 7),
    videoUrl: str(n, 8),
    videoThumbnailUrl: str(n, 9),
    createdAt: ts(n, 100),
  };
}

export function mapVideo(n: WireNode): Video {
  return {
    id: str(n, 1) ?? "",
    userId: str(n, 2) ?? "",
    mp4Url: str(n, 4),
    posterUrl: str(n, 5),
    gifUrl: str(n, 6),
    subtitleUrl: str(n, 7),
    durationMs: int(n, 16),
    publishedAt: ts(n, 20),
    shareUrl: str(n, 21),
    createdAt: ts(n, 100),
  };
}

export function mapSchedule(n: WireNode): Schedule {
  const scheduleId = str(n, 2) ?? "";
  return {
    id: scheduleId,
    oshiId: str(n, 1) ?? "",
    scheduleId,
    type: int(n, 3),
    title: str(n, 4),
    platform: str(n, 5),
    note: str(n, 7),
    coverUrl: str(n, 8),
    startAt: ts(n, 31),
    endAt: ts(n, 32),
    creator: mapUser(sub(n, 91)),
  };
}

// ---------------------------------------------------------------- 客户端

export function loadAuth(tokenFile = path.join(__dirname, "../data/token.json")): AuthContext {
  const envToken = process.env.REPLIVE_TOKEN;
  if (envToken) return { token: envToken, guestToken: process.env.REPLIVE_GUEST_TOKEN };
  if (!fs.existsSync(tokenFile)) {
    throw new Error(`找不到 ${tokenFile}，先运行: bun tools/extract-token.ts 或 bun cli.ts token login --id-token <...>`);
  }
  return JSON.parse(fs.readFileSync(tokenFile, "utf8"));
}

export function saveAuth(auth: AuthContext, tokenFile = path.join(__dirname, "../data/token.json")) {
  fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
  fs.writeFileSync(tokenFile, JSON.stringify(auth, null, 2));
}

export interface RpcResult {
  res: CallResult;
  node: WireNode | null;
}

export async function rpc(path: string, body: Uint8Array, auth: AuthContext, method?: "GET" | "POST"): Promise<RpcResult> {
  const res = await call(path, { auth, body, method });
  if (!res.ok || res.contentType.includes("json")) {
    const code = res.error?.code;
    // access token 过期时用 refresh token 换新的并重试一次
    if (code === "unauthenticated" && auth.refreshToken && path !== "/user.v1.UserService/RefreshAccessToken") {
      const { refreshAccessToken } = await import("./auth");
      const fresh = await refreshAccessToken(auth);
      auth.token = fresh.token;
      saveAuth(auth);
      const retry = await call(path, { auth, body, method });
      if (retry.ok && !retry.contentType.includes("json")) {
        return { res: retry, node: retry.bytes.length ? decodeWire(retry.bytes) : null };
      }
      const err = retry.error ?? { code: `http_${retry.status}`, message: retry.text.slice(0, 200) };
      const e2 = new Error(`${err.code}: ${err.message}`) as Error & { code?: string; status?: number };
      e2.code = err.code;
      e2.status = retry.status;
      throw e2;
    }
    const err = res.error ?? { code: `http_${res.status}`, message: res.text.slice(0, 200) };
    const e = new Error(`${err.code}: ${err.message}`) as Error & { code?: string; status?: number };
    e.code = err.code;
    e.status = res.status;
    throw e;
  }
  const node = res.bytes.length ? decodeWire(res.bytes) : null;
  return { res, node };
}

const S = {
  chat: "/user.v1.ChatService",
  user: "/user.v1.UserService",
  live: "/user.v1.LiveService",
  calendar: "/user.v1.CalendarService",
  common: "/user.v1.CommonService",
  payment: "/user.v1.PaymentService",
};

export const api = {
  async listChatRooms(auth: AuthContext, limit = 100): Promise<ChatRoom[]> {
    const { node } = await rpc(`${S.chat}/ListChatRooms`, new ProtoWriter().int(1, limit).finish(), auth);
    return rep(node, 1).map(mapChatRoom).filter((x): x is ChatRoom => !!x);
  },

  async getChatRoom(auth: AuthContext, userId: string, roomId: string) {
    const { node } = await rpc(`${S.chat}/GetChatRoom`, new ProtoWriter().string(1, userId).string(2, roomId).finish(), auth);
    return { room: mapChatRoom(sub(node, 1)), member: mapUser(sub(sub(node, 3), 4)), raw: node };
  },

  /** 一次拉一页消息；cursor 传上一页响应里的 nextCursor */
  async listChatMessages(
    auth: AuthContext,
    opts: { limit?: number; cursor?: string; direction?: 0 | 1 } = {},
  ): Promise<{ messages: ChatMessage[]; nextCursor: string; hasMore: boolean }> {
    const w = new ProtoWriter().int(1, opts.limit ?? 100).int(5, opts.direction ?? 1);
    if (opts.cursor) w.string(2, opts.cursor);
    const { node } = await rpc(`${S.chat}/ListChatMessagesOfJoinedChatRooms`, w.finish(), auth);
    return {
      messages: rep(node, 1).map(mapChatMessage),
      nextCursor: str(node, 3) ?? "",
      hasMore: (int(node, 2) ?? 0) !== 0,
    };
  },

  /** 拉全部历史消息（自动翻页） */
  async listAllChatMessages(
    auth: AuthContext,
    opts: { pageSize?: number; direction?: 0 | 1; onPage?: (page: ChatMessage[], total: number) => void; maxPages?: number } = {},
  ): Promise<ChatMessage[]> {
    const all: ChatMessage[] = [];
    let cursor = "";
    for (let page = 0; page < (opts.maxPages ?? 10000); page++) {
      const r = await this.listChatMessages(auth, { limit: opts.pageSize ?? 1000, cursor, direction: opts.direction ?? 1 });
      if (!r.messages.length) break;
      all.push(...r.messages);
      opts.onPage?.(r.messages, all.length);
      if (!r.nextCursor || r.nextCursor === cursor) break;
      cursor = r.nextCursor;
    }
    return all;
  },

  async getUser(auth: AuthContext, userId: string): Promise<User | undefined> {
    const { node } = await rpc(`${S.user}/GetUser`, new ProtoWriter().string(1, userId).finish(), auth);
    return mapUser(sub(node, 1) ?? node);
  },

  async getUserProfile(auth: AuthContext, userId: string): Promise<UserProfile | undefined> {
    const { node } = await rpc(`${S.user}/GetUserProfile`, new ProtoWriter().string(1, userId).finish(), auth);
    return mapProfile(sub(node, 1));
  },

  async getUserPrivate(auth: AuthContext) {
    const { node } = await rpc(`${S.user}/GetUserPrivate`, new Uint8Array(), auth);
    return node;
  },

  async getOshiProfile(auth: AuthContext, oshiId: string): Promise<Oshi | undefined> {
    const { node } = await rpc(`${S.user}/GetOshiProfile`, new ProtoWriter().string(1, oshiId).finish(), auth);
    return mapOshi(sub(node, 1));
  },

  async searchUsers(auth: AuthContext, query: string, limit = 20): Promise<User[]> {
    const { node } = await rpc(`${S.user}/SearchUsers`, new ProtoWriter().string(1, query).int(2, limit).finish(), auth);
    return rep(node, 1).map(mapUser).filter((x): x is User => !!x);
  },

  async listMyOshis(auth: AuthContext, limit = 100): Promise<Oshi[]> {
    const { node } = await rpc(`${S.user}/ListMyOshis`, new ProtoWriter().int(1, limit).finish(), auth);
    return rep(node, 1).map(mapOshi).filter((x): x is Oshi => !!x);
  },

  async listFollowings(auth: AuthContext, userId = "me", limit = 50): Promise<Oshi[]> {
    const { node } = await rpc(`${S.user}/ListFollowings`, new ProtoWriter().string(1, userId).int(3, limit).int(5, 2).finish(), auth);
    return rep(sub(node, 1), 3).map(mapOshi).filter((x): x is Oshi => !!x);
  },

  async listFollowedUsers(auth: AuthContext, userId = "me", limit = 100): Promise<{ users: User[]; nextPageToken: string }> {
    const { node } = await rpc(`${S.user}/ListFollowedUsers`, new ProtoWriter().string(1, userId).int(3, limit).finish(), auth);
    return {
      users: rep(node, 1).map(mapUser).filter((x): x is User => !!x),
      nextPageToken: str(node, 2) ?? "",
    };
  },

  async listRecommendedOshis(auth: AuthContext, limit = 20): Promise<{ oshis: Oshi[]; nextPageToken: string }> {
    const { node } = await rpc(`${S.user}/ListRecommendedOshis`, new ProtoWriter().int(2, limit).finish(), auth);
    return {
      oshis: rep(node, 1).map(mapOshi).filter((x): x is Oshi => !!x),
      nextPageToken: str(node, 2) ?? "",
    };
  },

  /** 拉某用户全部视频（page token 透传） */
  async listUserVideos(
    auth: AuthContext,
    userId: string,
    opts: { limit?: number; all?: boolean; onPage?: (videos: Video[], total: number) => void } = {},
  ): Promise<Video[]> {
    const out: Video[] = [];
    let token = "";
    for (let i = 0; i < 200; i++) {
      const w = new ProtoWriter().string(1, userId).int(2, opts.limit ?? 100);
      if (token) w.string(3, token);
      const { node } = await rpc(`${S.live}/ListUserVideosV2`, w.finish(), auth);
      const videos = rep(node, 1).map(mapVideo);
      out.push(...videos);
      opts.onPage?.(videos, out.length);
      token = str(node, 4) ?? "";
      if (!opts.all || !token || !videos.length) break;
    }
    return out;
  },

  async listSchedules(
    auth: AuthContext,
    opts: { oshiId: string; from: { year: number; month: number; day: number }; to: { year: number; month: number; day: number }; limit?: number },
  ): Promise<Schedule[]> {
    const date = (d: { year: number; month: number; day: number }) =>
      new ProtoWriter().int(1, d.year).int(2, d.month).int(3, d.day).finish();
    const w = new ProtoWriter().string(1, opts.oshiId).bytes(2, date(opts.from)).bytes(3, date(opts.to)).int(4, opts.limit ?? 2000);
    const { node } = await rpc(`${S.calendar}/ListSchedules`, w.finish(), auth);
    return rep(node, 1).map(mapSchedule);
  },

  async listJoinedSchedules(
    auth: AuthContext,
    opts: { from: { year: number; month: number; day: number }; to: { year: number; month: number; day: number }; limit?: number },
  ) {
    const date = (d: { year: number; month: number; day: number }) =>
      new ProtoWriter().int(1, d.year).int(2, d.month).int(3, d.day).finish();
    const w = new ProtoWriter().int(1, opts.limit ?? 2000).bytes(3, date(opts.from)).bytes(4, date(opts.to));
    const { node } = await rpc(`${S.calendar}/ListJoinedSchedules`, w.finish(), auth);
    return rep(node, 1).map(mapSchedule);
  },

  async getCoinRate(auth: AuthContext) {
    const { node } = await rpc(`${S.payment}/GetCoinRate`, new Uint8Array(), auth);
    const rate = sub(node, 1);
    return { currency: str(rate, 1), coinPerUnit: int(rate, 2), symbol: str(rate, 4) };
  },
};
