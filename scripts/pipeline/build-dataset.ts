/**
 * 把 dump 原始数据清洗成客户端可直接消费的规范化数据集。
 *
 * 输入：data/dump/<timestamp>/（tools/dump-all.ts 的产物）
 * 输出：data/archive/v1/
 *   manifest.json            数据集版本、计数、文件清单（sha256/bytes）
 *   rooms.json               房间列表 + 每个房间的统计
 *   users.json               userId -> 规范化用户
 *   oshis.json               oshiId -> 艺人
 *   stats.json               全局统计（时间分布、类型、媒体数）
 *   media.json               URL -> 媒体条目（下载/优化阶段填充）
 *   rooms/<roomId>/messages.json   按时间升序的规范化消息
 *   rooms/<roomId>/days.json       日期索引（跳转用）
 *
 * 用法：bun pipeline/build-dataset.ts [--dump <dir>] [--out <dir>]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const dumpRoot = path.join(__dirname, "../data/dump");
const dump = path.resolve(
  arg("--dump") ??
    fs
      .readdirSync(dumpRoot)
      .map((d) => path.join(dumpRoot, d))
      .filter((p) => fs.existsSync(path.join(p, "manifest.json")))
      .sort()
      .pop()!,
);
const out = path.resolve(arg("--out") ?? path.join(__dirname, "../data/archive/v1"));

const read = (rel: string) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dump, rel), "utf8"));
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------- 类型

interface ArchiveUser {
  id: string;
  username?: string;
  displayName?: string;
  avatar?: string;
  bio?: string;
  background?: string;
  icon?: string;
  createdAt?: string;
  followerCount?: number;
  oshiId?: string;
  profileUrl?: string;
  oshiUrl?: string;
}

interface ArchiveOshi {
  id: string;
  name?: string;
  avatar?: string;
  userId?: string;
  profileUrl?: string;
  createdAt?: string;
}

interface ArchiveMediaRef {
  url: string;
  kind: "message-image" | "message-video" | "message-video-thumb" | "avatar" | "background" | "oshi-avatar" | "prime-cover";
  ref: string;
}

interface ArchiveMessage {
  id: string;
  roomId: string;
  senderId: string;
  type: "text" | "image" | "video" | "unknown";
  text?: string;
  translation?: string;
  createdAt: string;
  date: string;
  ts: number;
  media?: {
    image?: string;
    video?: string;
    thumbnail?: string;
  };
}

interface ArchiveRoom {
  id: string;
  ownerUserId: string;
  ownerId?: string;
  owner?: ArchiveUser;
  fanCount?: number;
  createdAt?: string;
  lastMessageAt?: string;
  messageCount: number;
  firstMessageAt?: string;
  lastMessageDate?: string;
  firstMessageDate?: string;
  daysWithMessages?: number;
  mediaCount?: { images: number; videos: number };
}

// ---------------------------------------------------------------- 读取 dump

const rawMessages: any[] = read("chat/messages.json") ?? [];
const rawRooms: any[] = read("chat/rooms.json") ?? [];
const rawPrimeRooms: any[] = read("chat/prime-rooms.json") ?? [];
// 推荐列表是全局内容而非账号数据，保留在 raw dump，不进入归档数据集
const rawMyOshis: any[] = read("oshis/my-oshis.json") ?? [];
const rawFollowings: any[] = read("oshis/followings.json") ?? [];
const rawMe = read("account/me.json") as ArchiveUser | null;
const rawMeProfile = read("account/me-profile.json") as ArchiveUser | null;

// users 目录里每个人可能有 user.json / profile.json
const users = new Map<string, ArchiveUser>();
function mergeUser(u: any) {
  if (!u?.id) return;
  const prev = users.get(u.id) ?? { id: u.id };
  users.set(u.id, {
    ...prev,
    ...Object.fromEntries(Object.entries(u).filter(([, v]) => v !== undefined && v !== null && v !== "")),
  });
}
for (const dir of fs.existsSync(path.join(dump, "users")) ? fs.readdirSync(path.join(dump, "users")) : []) {
  if (dir.endsWith(".json")) continue;
  mergeUser(read(`users/${dir}/user.json`));
  mergeUser(read(`users/${dir}/profile.json`));
}
mergeUser(rawMe);
mergeUser(rawMeProfile);
for (const m of rawMessages) mergeUser(m.sender);
for (const r of rawRooms) mergeUser(r.owner);

// oshis：my-oshis / followings / recommended / 房间 owner 的 oshiId
const oshis = new Map<string, ArchiveOshi>();
function mergeOshi(o: any) {
  if (!o?.id) return;
  const prev = oshis.get(o.id) ?? { id: o.id };
  oshis.set(o.id, {
    ...prev,
    ...Object.fromEntries(Object.entries({ ...o, userId: o.user?.id ?? o.userId, createdAt: o.createdAt }).filter(([, v]) => v !== undefined && v !== null && v !== "")),
  });
  mergeUser(o.user);
}
for (const list of [rawMyOshis, rawFollowings]) for (const o of list) mergeOshi(o);

// ---------------------------------------------------------------- 规范化消息

// 展示时区统一 JST（UTC+9），日期索引与统计都按 JST 切日，
// 否则 23:30 JST 的消息会被归到前一天的 UTC 日期。
const jstDate = (iso: string) =>
  new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);

const roomIds = new Set<string>(rawRooms.map((r) => r.id ?? r.roomId));
for (const m of rawMessages) if (m.roomId) roomIds.add(m.roomId);

// 译文来自版本库里的 scripts/translations.json（messageId -> 简体中文）。
// 条目缺失时该消息不写 translation，前端据此隐藏译文入口。
const translationsFile = path.join(__dirname, "../translations.json");
const translations: Record<string, string> = fs.existsSync(translationsFile)
  ? JSON.parse(fs.readFileSync(translationsFile, "utf8"))
  : {};
const translationOf = (id: string) => {
  const value = translations[id];
  return typeof value === "string" && value.trim() ? value : undefined;
};

const messagesByRoom = new Map<string, ArchiveMessage[]>();
for (const m of rawMessages) {
  if (!m.id || !m.roomId) continue;
  const ts = m.createdAt ? new Date(m.createdAt).getTime() : 0;
  const createdAt = m.createdAt ?? new Date(ts).toISOString();
  const media: ArchiveMessage["media"] = {};
  if (m.imageUrl) media.image = m.imageUrl;
  if (m.videoUrl) media.video = m.videoUrl;
  if (m.videoThumbnailUrl) media.thumbnail = m.videoThumbnailUrl;
  const translation = translationOf(m.id);
  const msg: ArchiveMessage = {
    id: m.id,
    roomId: m.roomId,
    senderId: m.senderId ?? m.sender?.id ?? "",
    type: m.type ?? "unknown",
    ...(m.text ? { text: m.text } : {}),
    ...(translation ? { translation } : {}),
    createdAt,
    date: jstDate(createdAt),
    ts,
    ...(Object.keys(media).length ? { media } : {}),
  };
  if (!messagesByRoom.has(m.roomId)) messagesByRoom.set(m.roomId, []);
  messagesByRoom.get(m.roomId)!.push(msg);
}

// ---------------------------------------------------------------- 房间与统计

const rooms: ArchiveRoom[] = [];
for (const id of roomIds) {
  const meta = rawRooms.find((r) => (r.id ?? r.roomId) === id);
  const msgs = (messagesByRoom.get(id) ?? []).sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));
  messagesByRoom.set(id, msgs);
  if (!msgs.length && !meta) continue;

  let images = 0;
  let videos = 0;
  const days = new Set<string>();
  for (const m of msgs) {
    if (m.type === "image") images++;
    if (m.type === "video") videos++;
    days.add(m.date);
  }
  const room: ArchiveRoom = {
    id,
    ownerUserId: meta?.ownerUserId ?? meta?.owner?.id ?? "",
    ownerId: meta?.owner?.id,
    owner: meta?.owner,
    fanCount: meta?.fanCount,
    createdAt: meta?.createdAt,
    lastMessageAt: meta?.lastMessageAt ?? msgs.at(-1)?.createdAt,
    messageCount: msgs.length,
    firstMessageAt: msgs[0]?.createdAt,
    firstMessageDate: msgs[0]?.date,
    lastMessageDate: msgs.at(-1)?.date,
    daysWithMessages: days.size,
    mediaCount: { images, videos },
  };
  if (room.owner) mergeUser(room.owner);
  rooms.push(room);
}
rooms.sort((a, b) => (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""));

// ---------------------------------------------------------------- 全局统计

const all = rooms.flatMap((r) => messagesByRoom.get(r.id) ?? []);
const byType: Record<string, number> = {};
const byDate: Record<string, number> = {};
const byHour = Array(24).fill(0);
const byWeekday = Array(7).fill(0);
for (const m of all) {
  byType[m.type] = (byType[m.type] ?? 0) + 1;
  const d = new Date(m.ts + 9 * 3600 * 1000);
  byDate[m.date] = (byDate[m.date] ?? 0) + 1;
  byHour[d.getUTCHours()]++;
  byWeekday[d.getUTCDay()]++;
}
const stats = {
  generatedAt: new Date().toISOString(),
  totalMessages: all.length,
  totalRooms: rooms.length,
  totalUsers: users.size,
  totalOshis: oshis.size,
  byType,
  firstMessageAt: all.length ? new Date(Math.min(...all.map((m) => m.ts))).toISOString() : null,
  lastMessageAt: all.length ? new Date(Math.max(...all.map((m) => m.ts))).toISOString() : null,
  daysWithMessages: Object.keys(byDate).length,
  byDate,
  byHour,
  byWeekday,
  media: {
    images: all.filter((m) => m.media?.image).length,
    videos: all.filter((m) => m.media?.video).length,
  },
};

// ---------------------------------------------------------------- 媒体清单

const media = new Map<string, ArchiveMediaRef>();
const addMedia = (url: string | undefined, kind: ArchiveMediaRef["kind"], ref: string) => {
  if (url && /^https?:/.test(url) && !media.has(url)) media.set(url, { url, kind, ref });
};
for (const m of all) {
  addMedia(m.media?.image, "message-image", m.id);
  addMedia(m.media?.video, "message-video", m.id);
  addMedia(m.media?.thumbnail, "message-video-thumb", m.id);
}
for (const u of users.values()) {
  addMedia(u.avatar, "avatar", u.id);
  addMedia(u.background, "background", u.id);
}
for (const o of oshis.values()) addMedia(o.avatar, "oshi-avatar", o.id);
for (const r of rawPrimeRooms) addMedia(r.coverUrl, "prime-cover", r.oshiId);

const keyOf = (url: string) => crypto.createHash("sha256").update(url).digest("hex").slice(0, 16);
const optIndexFile = path.join(__dirname, "../data/archive/media-public/index.json");
const optIndex: Record<string, any> = fs.existsSync(optIndexFile) ? JSON.parse(fs.readFileSync(optIndexFile, "utf8")) : {};

function variantsFor(key: string, kind: string) {
  const opt = optIndex[key];
  if (!opt) return undefined;
  const variants: Record<string, { path: string; bytes: number }> = {};
  for (const size of ["1600", "400", "256"]) {
    if (opt[size]) variants[`w${size}`] = { path: `media/${opt[size].file}`, bytes: opt[size].bytes };
  }
  if (opt.video) variants.video = { path: `media/${opt.video.file}`, bytes: opt.video.bytes };
  return Object.keys(variants).length ? variants : undefined;
}

let publicBytesTotal = 0;
const mediaManifest = {
  total: media.size,
  publicBytes: 0,
  entries: [...media.values()].map((m) => {
    const key = keyOf(m.url);
    const ext = (() => {
      const p = new URL(m.url).pathname;
      const m2 = p.match(/\.([a-z0-9]{2,5})$/i);
      return m2 ? m2[1].toLowerCase() : "bin";
    })();
    const variants = variantsFor(key, m.kind);
    const publicBytes = variants ? Object.values(variants).reduce((n, v) => n + v.bytes, 0) : 0;
    publicBytesTotal += publicBytes;
    // 宽高用于客户端预留占位，避免图片加载造成的 CLS
    const size = optIndex[key]?.size;
    const entry: Record<string, unknown> = { key, ...m, master: `media-originals/${key}.${ext}`, variants, publicBytes };
    if (size?.width && size?.height) {
      entry.width = size.width;
      entry.height = size.height;
    }
    return entry;
  }),
};
mediaManifest.publicBytes = publicBytesTotal;

// ---------------------------------------------------------------- 写出

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const write = (rel: string, data: unknown) => {
  const file = path.join(out, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  return file;
};

const files: { path: string; bytes: number; sha256: string }[] = [];
const track = (rel: string, file: string) => {
  files.push({ path: rel, bytes: fs.statSync(file).size, sha256: crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex") });
};

for (const room of rooms) {
  const msgs = messagesByRoom.get(room.id) ?? [];
  const dayMap = new Map<string, number>();
  msgs.forEach((m, i) => {
    if (!dayMap.has(m.date)) dayMap.set(m.date, i);
  });
  const days = [...dayMap.entries()].map(([date, index]) => ({ date, index }));
  const rel = `rooms/${room.id}/messages.json`;
  track(rel, write(rel, msgs));
  track(`rooms/${room.id}/days.json`, write(`rooms/${room.id}/days.json`, days));
}

track("rooms.json", write("rooms.json", rooms));
track("users.json", write("users.json", [...users.values()].sort((a, b) => a.id.localeCompare(b.id))));
track("oshis.json", write("oshis.json", [...oshis.values()].sort((a, b) => a.id.localeCompare(b.id))));
track("stats.json", write("stats.json", stats));
track("media.json", write("media.json", mediaManifest));

const datasetVersion = `v1-${crypto.createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0, 8)}`;
const manifest = {
  datasetVersion,
  generatedAt: new Date().toISOString(),
  source: { dump: path.basename(dump) },
  counts: {
    rooms: rooms.length,
    users: users.size,
    oshis: oshis.size,
    messages: all.length,
    media: media.size,
    mediaPublicBytes: mediaManifest.publicBytes,
  },
  stats: {
    firstMessageAt: stats.firstMessageAt,
    lastMessageAt: stats.lastMessageAt,
    daysWithMessages: stats.daysWithMessages,
  },
  files,
};
write("manifest.json", manifest);

const translated = all.filter((m) => m.translation).length;
console.log("数据集输出:", out);
console.log("版本:", datasetVersion);
console.log("译文:", `${translated}/${all.length}`);
console.log("房间:", rooms.length, "消息:", all.length, "用户:", users.size, "艺人:", oshis.size, "媒体:", media.size);
console.log("文件:", files.length, "总大小:", (files.reduce((n, f) => n + f.bytes, 0) / 1024).toFixed(0), "KB");
