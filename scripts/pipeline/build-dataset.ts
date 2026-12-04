/**
 * 把 dump 原始数据清洗成客户端可直接消费的规范化数据集。
 *
 * 边界：站点面向公众，只收录艺人一侧的内容。账号本人（dump manifest 里的
 * `account.userId`）的消息与资料全部排除；艺人消息里点名的本人昵称替换成
 * 占位符 `○○さん`，原文只留在 dump。
 *
 * 输入：data/dump/<timestamp>/（tools/dump-all.ts 的产物）
 * 输出：data/archive/v2/
 *   manifest.json            数据集版本、计数、文件清单（sha256/bytes）
 *   rooms.json               房间列表 + 每个房间的统计
 *   users.json               艺人用户
 *   oshis.json               艺人
 *   oshis/<oshiId>.json      单个艺人的资料与统计
 *   stats.json               全局统计（时间分布、类型、媒体、连续活跃）
 *   media.json               URL -> 媒体条目（下载/优化阶段填充）
 *   schedules.json           两个艺人的全部日程，按 startAt 升序
 *   videos.json              直播视频元数据 + 字幕文本
 *   prime.json               付费私信按艺人分组
 *   rooms/<roomId>/messages.json   按时间升序的艺人消息
 *   rooms/<roomId>/days.json       日期索引（跳转用）
 *
 * 用法：bun pipeline/build-dataset.ts [--dump <dir>] [--out <dir>]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import { arg, datasetPath } from "./args";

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
const out = datasetPath(arg("--out"), "v2");

const read = (rel: string) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dump, rel), "utf8"));
  } catch {
    return null;
  }
};

const dumpManifest = read("manifest.json") ?? {};
const dumpFinishedAt: string = dumpManifest.finishedAt ?? dumpManifest.startedAt ?? "";
/** 账号本人；所有涉及它的数据都不进入数据集。 */
const ME_USER_ID: string = dumpManifest.account?.userId ?? "3c6f015c-a221-49a2-88aa-b9d03460c641";

// ---------------------------------------------------------------- 去标识

/**
 * 艺人原文里会出现账号昵称。站点给别人看，名字换成占位符，
 * 同时吞掉后面紧跟的敬称，避免出现「○○さんさん」。
 */
const NAME_PATTERN = /Chilfish\s*(?:様|さん|ちゃん|くん|氏)?/gi;
const PLACEHOLDER = "○○さん";

function redact(text: string | undefined): string | undefined {
  if (!text) return text;
  return text.replace(NAME_PATTERN, PLACEHOLDER);
}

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
  fanName?: string;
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

type MediaKind =
  | "message-image"
  | "message-video"
  | "message-video-thumb"
  | "avatar"
  | "background"
  | "oshi-avatar"
  | "prime-cover"
  | "schedule-cover"
  | "video-poster";

interface ArchiveMediaRef {
  url: string;
  kind: MediaKind;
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

interface ArchiveSchedule {
  id: string;
  oshiId: string;
  type: number;
  title?: string;
  platform?: string;
  note?: string;
  coverUrl?: string;
  startAt: string;
  endAt?: string;
  /** 晚于抓取时点，属于周更日程的外推，不是已发生的事实。 */
  estimated?: boolean;
}

interface ArchiveVideo {
  id: string;
  oshiId: string;
  publishedAt?: string;
  durationMs?: number;
  shareUrl?: string;
  posterUrl?: string;
  subtitleUrl?: string;
  subtitleText?: string;
}

// ---------------------------------------------------------------- 读取 dump

const rawMessages: any[] = read("chat/messages.json") ?? [];
const rawPrimeMessages: any[] = read("chat/prime-messages.json") ?? [];
const rawRooms: any[] = read("chat/rooms.json") ?? [];
// 推荐列表是全局内容而非账号数据，保留在 raw dump，不进入归档数据集
const rawMyOshis: any[] = read("oshis/my-oshis.json") ?? [];
const rawFollowings: any[] = read("oshis/followings.json") ?? [];

// users 目录里每个人可能有 user.json / profile.json。本人目录直接跳过。
const users = new Map<string, ArchiveUser>();
function mergeUser(u: any) {
  if (!u?.id || u.id === ME_USER_ID) return;
  const prev = users.get(u.id) ?? { id: u.id };
  users.set(u.id, {
    ...prev,
    ...Object.fromEntries(Object.entries(u).filter(([, v]) => v !== undefined && v !== null && v !== "")),
  });
}
for (const dir of fs.existsSync(path.join(dump, "users")) ? fs.readdirSync(path.join(dump, "users")) : []) {
  if (dir.endsWith(".json") || dir === ME_USER_ID) continue;
  mergeUser(read(`users/${dir}/user.json`));
  mergeUser(read(`users/${dir}/profile.json`));
}

// oshis：my-oshis + followings 是艺人全集。
const oshis = new Map<string, ArchiveOshi>();
function mergeOshi(o: any) {
  if (!o?.id) return;
  const prev = oshis.get(o.id) ?? { id: o.id };
  oshis.set(o.id, {
    ...prev,
    ...Object.fromEntries(
      Object.entries({ ...o, userId: o.user?.id ?? o.userId, createdAt: o.createdAt }).filter(
        ([, v]) => v !== undefined && v !== null && v !== "",
      ),
    ),
  });
  mergeUser(o.user);
}
for (const list of [rawMyOshis, rawFollowings]) for (const o of list) mergeOshi(o);

const artistUserIds = new Set<string>();
for (const o of oshis.values()) if (o.userId) artistUserIds.add(o.userId);
for (const u of users.values()) if (u.oshiId) artistUserIds.add(u.id);
/** 权威判定：只有艺人发言进入站点。 */
const isArtistMessage = (m: any) => {
  const senderId: string = m.sender?.id ?? m.senderId ?? "";
  if (!senderId || senderId === ME_USER_ID) return false;
  return artistUserIds.has(senderId) || oshis.has(m.sender?.oshiId ?? "");
};
const oshiOfUser = (userId: string): string | undefined => {
  for (const o of oshis.values()) if (o.userId === userId) return o.id;
  return users.get(userId)?.oshiId;
};

// ---------------------------------------------------------------- 规范化消息

// 展示时区统一 JST（UTC+9），日期索引与统计都按 JST 切日，
// 否则 23:30 JST 的消息会被归到前一天的 UTC 日期。
const jstDate = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);

// 译文来自版本库里的 scripts/translations.json（messageId -> 简体中文）。
// 条目缺失时该消息不写 translation，前端据此隐藏译文入口。
const translationsFile = path.join(__dirname, "../translations.json");
const translations: Record<string, string> = fs.existsSync(translationsFile)
  ? JSON.parse(fs.readFileSync(translationsFile, "utf8"))
  : {};
const translationOf = (id: string) => {
  const value = redact(translations[id]);
  return typeof value === "string" && value.trim() ? value : undefined;
};

/** 付费消息的文本在字段 7、类型在字段 5；伪装成 imageUrl 的文本要还原。 */
function normalizeRawMessage(m: any): any {
  if (m.type !== "unknown") return m;
  if (m.imageUrl && !/^https?:/.test(m.imageUrl)) {
    return { ...m, type: "text", text: m.text ?? m.imageUrl, imageUrl: undefined };
  }
  return m;
}

const roomOfOshi = new Map<string, string>();
for (const r of rawRooms) {
  const ownerId = r.owner?.id ?? r.ownerUserId;
  const oshiId = r.owner?.oshiId ?? (ownerId ? oshiOfUser(ownerId) : undefined);
  if (oshiId) roomOfOshi.set(r.id ?? r.roomId, oshiId);
}

const messagesByRoom = new Map<string, ArchiveMessage[]>();
for (const raw of rawMessages) {
  const m = normalizeRawMessage(raw);
  if (!m.id || !m.roomId || !isArtistMessage(m)) continue;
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
    senderId: m.sender?.id ?? m.senderId ?? "",
    type: m.type ?? "unknown",
    ...(m.text ? { text: redact(m.text) } : {}),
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
for (const r of rawRooms) {
  const id = r.id ?? r.roomId;
  const msgs = (messagesByRoom.get(id) ?? []).sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));
  messagesByRoom.set(id, msgs);
  if (!msgs.length) continue;

  let images = 0;
  let videos = 0;
  const days = new Set<string>();
  for (const m of msgs) {
    if (m.type === "image") images++;
    if (m.type === "video") videos++;
    days.add(m.date);
  }
  const owner = r.owner;
  const room: ArchiveRoom = {
    id,
    ownerUserId: r.ownerUserId ?? owner?.id ?? "",
    ownerId: owner?.id,
    owner,
    fanCount: r.fanCount,
    createdAt: r.createdAt,
    lastMessageAt: r.lastMessageAt ?? msgs.at(-1)?.createdAt,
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

const all = rooms.flatMap((r) => messagesByRoom.get(r.id) ?? []);

// ---------------------------------------------------------------- 日程

const schedules: ArchiveSchedule[] = [];
const scheduleSeen = new Set<string>();
for (const oshiId of oshis.keys()) {
  const list: any[] = read(`oshis/${oshiId}/schedules.json`) ?? [];
  for (const s of list) {
    if (!s?.id || scheduleSeen.has(s.id)) continue;
    scheduleSeen.add(s.id);
    const startAt: string = s.startAt;
    if (!startAt) continue;
    const entry: ArchiveSchedule = {
      id: s.id,
      oshiId,
      type: Number(s.type ?? 0),
      startAt,
    };
    if (s.title) entry.title = redact(s.title);
    if (s.platform) entry.platform = redact(s.platform);
    if (s.note) entry.note = redact(s.note);
    if (s.coverUrl) entry.coverUrl = s.coverUrl;
    if (s.endAt) entry.endAt = s.endAt;
    if (dumpFinishedAt && startAt > dumpFinishedAt) entry.estimated = true;
    schedules.push(entry);
  }
}
schedules.sort((a, b) => a.startAt.localeCompare(b.startAt) || a.id.localeCompare(b.id));

// ---------------------------------------------------------------- 直播视频

// 字幕由 pipeline/fetch-subtitles.ts 预下载到 data/archive/subtitles.json。
const subtitlesFile = path.join(__dirname, "../data/archive/subtitles.json");
const subtitles: Record<string, string> = fs.existsSync(subtitlesFile)
  ? JSON.parse(fs.readFileSync(subtitlesFile, "utf8"))
  : {};

const videos: ArchiveVideo[] = [];
for (const oshiId of oshis.keys()) {
  const list: any[] = read(`oshis/${oshiId}/videos.json`) ?? [];
  for (const v of list) {
    if (!v?.id) continue;
    const entry: ArchiveVideo = { id: v.id, oshiId };
    if (v.publishedAt) entry.publishedAt = v.publishedAt;
    if (v.durationMs) entry.durationMs = v.durationMs;
    if (v.shareUrl) entry.shareUrl = v.shareUrl;
    if (v.posterUrl) entry.posterUrl = v.posterUrl;
    if (v.subtitleUrl) entry.subtitleUrl = v.subtitleUrl;
    const text = subtitles[v.id];
    if (text) entry.subtitleText = text;
    videos.push(entry);
  }
}
videos.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));

// ---------------------------------------------------------------- 付费私信

const prime: { oshiId: string; messages: ArchiveMessage[] }[] = [];
let primeUnknown = 0;
for (const raw of rawPrimeMessages) {
  const m = normalizeRawMessage(raw);
  if (!m.id) continue;
  const senderId = m.sender?.id ?? m.senderId ?? "";
  if (!senderId || senderId === ME_USER_ID) continue;
  const oshiId = (m.sender?.oshiId && oshis.has(m.sender.oshiId) ? m.sender.oshiId : undefined) ?? oshiOfUser(senderId);
  if (!oshiId || !oshis.has(oshiId)) {
    primeUnknown += 1;
    continue;
  }
  const ts = m.createdAt ? new Date(m.createdAt).getTime() : 0;
  const createdAt = m.createdAt ?? new Date(ts).toISOString();
  const msg: ArchiveMessage = {
    id: m.id,
    roomId: oshiId,
    senderId,
    type: m.type ?? "unknown",
    ...(m.text ? { text: redact(m.text) } : {}),
    createdAt,
    date: jstDate(createdAt),
    ts,
  };
  let bucket = prime.find((p) => p.oshiId === oshiId);
  if (!bucket) {
    bucket = { oshiId, messages: [] };
    prime.push(bucket);
  }
  bucket.messages.push(msg);
}
for (const bucket of prime) bucket.messages.sort((a, b) => a.ts - b.ts);

// ---------------------------------------------------------------- 全局统计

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

const sortedDates = Object.keys(byDate).sort();
let longestStreak = 0;
let streak = 0;
let previousDate = "";
for (const date of sortedDates) {
  const previous = previousDate ? new Date(`${previousDate}T00:00:00Z`).getTime() : 0;
  const current = new Date(`${date}T00:00:00Z`).getTime();
  streak = previous && current - previous === 86_400_000 ? streak + 1 : 1;
  if (streak > longestStreak) longestStreak = streak;
  previousDate = date;
}

const stats = {
  generatedAt: new Date().toISOString(),
  totalMessages: all.length,
  totalRooms: rooms.length,
  totalUsers: users.size,
  totalOshis: oshis.size,
  totalSchedules: schedules.length,
  totalVideos: videos.length,
  byType,
  firstMessageAt: all.length ? new Date(Math.min(...all.map((m) => m.ts))).toISOString() : null,
  lastMessageAt: all.length ? new Date(Math.max(...all.map((m) => m.ts))).toISOString() : null,
  daysWithMessages: sortedDates.length,
  longestStreak,
  byDate,
  byHour,
  byWeekday,
  media: {
    images: all.filter((m) => m.media?.image).length,
    videos: all.filter((m) => m.media?.video).length,
  },
};

// ---------------------------------------------------------------- 每个艺人的摘要

const oshiSummaries = new Map<string, Record<string, unknown>>();
for (const oshi of oshis.values()) {
  const oshiSchedules = schedules.filter((s) => s.oshiId === oshi.id);
  const oshiVideos = videos.filter((v) => v.oshiId === oshi.id);
  const oshiMessages = prime.find((p) => p.oshiId === oshi.id)?.messages.length ?? 0;
  const scheduleDates = new Set(oshiSchedules.map((s) => jstDate(s.startAt)));
  oshiSummaries.set(oshi.id, {
    id: oshi.id,
    name: oshi.name,
    avatar: oshi.avatar,
    userId: oshi.userId,
    profileUrl: oshi.profileUrl,
    createdAt: oshi.createdAt,
    user: oshi.userId ? users.get(oshi.userId) : undefined,
    counts: {
      schedules: oshiSchedules.length,
      upcomingSchedules: oshiSchedules.filter((s) => s.estimated).length,
      scheduleDays: scheduleDates.size,
      videos: oshiVideos.length,
      primeMessages: oshiMessages,
    },
  });
}

// ---------------------------------------------------------------- 媒体清单

const media = new Map<string, ArchiveMediaRef>();
const addMedia = (url: string | undefined, kind: MediaKind, ref: string) => {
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
for (const s of schedules) addMedia(s.coverUrl, "schedule-cover", s.id);
for (const v of videos) addMedia(v.posterUrl, "video-poster", v.id);

const keyOf = (url: string) => crypto.createHash("sha256").update(url).digest("hex").slice(0, 16);
const optIndexFile = path.join(__dirname, "../data/archive/media-public/index.json");
const optIndex: Record<string, any> = fs.existsSync(optIndexFile) ? JSON.parse(fs.readFileSync(optIndexFile, "utf8")) : {};

function variantsFor(key: string) {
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
    const variants = variantsFor(key);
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
  files.push({
    path: rel,
    bytes: fs.statSync(file).size,
    sha256: crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
  });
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
for (const [oshiId, summary] of oshiSummaries) {
  track(`oshis/${oshiId}.json`, write(`oshis/${oshiId}.json`, summary));
}
track("stats.json", write("stats.json", stats));
track("schedules.json", write("schedules.json", schedules));
track("videos.json", write("videos.json", videos));
track("prime.json", write("prime.json", prime));
track("media.json", write("media.json", mediaManifest));

const datasetVersion = `v2-${crypto.createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0, 8)}`;
const manifest = {
  datasetVersion,
  generatedAt: new Date().toISOString(),
  source: { dump: path.basename(dump), dumpFinishedAt },
  counts: {
    rooms: rooms.length,
    users: users.size,
    oshis: oshis.size,
    messages: all.length,
    schedules: schedules.length,
    videos: videos.length,
    primeMessages: prime.reduce((n, p) => n + p.messages.length, 0),
    media: media.size,
    mediaPublicBytes: mediaManifest.publicBytes,
  },
  stats: {
    firstMessageAt: stats.firstMessageAt,
    lastMessageAt: stats.lastMessageAt,
    daysWithMessages: stats.daysWithMessages,
    longestStreak: stats.longestStreak,
  },
  files,
};
write("manifest.json", manifest);

const translated = all.filter((m) => m.translation).length;
const excluded = rawMessages.length - all.length;
console.log("数据集输出:", out);
console.log("版本:", datasetVersion);
console.log("译文:", `${translated}/${all.length}`);
console.log(
  "房间:",
  rooms.length,
  "消息:",
  all.length,
  `(排除本人 ${excluded} 条)`,
  "艺人:",
  oshis.size,
  "日程:",
  schedules.length,
  "视频:",
  videos.length,
  "私信:",
  manifest.counts.primeMessages,
);
if (primeUnknown) console.log("付费消息无法归属艺人，已跳过:", primeUnknown, "条");
console.log("媒体:", media.size, "公开体积:", (mediaManifest.publicBytes / 1024 / 1024).toFixed(1), "MB");
console.log("文件:", files.length, "总大小:", (files.reduce((n, f) => n + f.bytes, 0) / 1024).toFixed(0), "KB");
