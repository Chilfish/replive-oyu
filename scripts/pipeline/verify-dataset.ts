/**
 * 数据集完整性校验（构建后、上传前跑）。
 *
 * 除了计数与哈希，还守住「只呈现艺人」这条边界：本人账号的 id、昵称
 * 不能在数据集里出现，消息发送者必须是艺人。
 *
 * 用法：bun pipeline/verify-dataset.ts [v2 | <dir>]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";
import { datasetPath } from "./args";

const dir = datasetPath(process.argv[2], "v2");
const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8"));
/** v1 没有日程/视频/私信，缺文件时按空数组处理，其余缺失照常报错。 */
const readList = (rel: string) => (fs.existsSync(path.join(dir, rel)) ? read(rel) : []);
const errors: string[] = [];
const check = (cond: any, msg: string) => {
  if (!cond) errors.push(msg);
};

const manifest = read("manifest.json");
const rooms = read("rooms.json");
const users = read("users.json");
const oshis = read("oshis.json");
const media = read("media.json");
const stats = read("stats.json");
const schedules = readList("schedules.json");
const videos = readList("videos.json");
const prime = readList("prime.json");

/** 站点只呈现艺人：本人账号与昵称不应出现在任何输出文件里。 */
const ME_USER_ID = "3c6f015c-a221-49a2-88aa-b9d03460c641";
const NAME_PATTERN = /chilfish/i;
const artistUserIds = new Set<string>();
for (const o of oshis) if (o.userId) artistUserIds.add(o.userId);
for (const u of users) if (u.oshiId) artistUserIds.add(u.id);
const oshiIds = new Set(oshis.map((o: any) => o.id));

const userIds = new Set(users.map((u: any) => u.id));
// 译文对照表按 messageId 索引，拼错的 id 不会报错却静默丢失译文，这里对一次账。
const translationsFile = path.join(__dirname, "../translations.json");
const translationIds = new Set(
  fs.existsSync(translationsFile) ? Object.keys(JSON.parse(fs.readFileSync(translationsFile, "utf8"))) : [],
);
const seenIds = new Set<string>();
let totalMessages = 0;

for (const room of rooms) {
  const messages = read(`rooms/${room.id}/messages.json`);
  const days = read(`rooms/${room.id}/days.json`);
  totalMessages += messages.length;

  check(messages.length === room.messageCount, `${room.id}: messageCount ${room.messageCount} != actual ${messages.length}`);
  const ids = new Set<string>();
  let prev = -Infinity;
  messages.forEach((m: any, i: number) => {
    check(!!m.id, `${room.id}[${i}]: missing id`);
    check(!ids.has(m.id), `${room.id}: duplicate id ${m.id}`);
    ids.add(m.id);
    seenIds.add(m.id);
    check(userIds.has(m.senderId), `${room.id}[${i}]: unknown sender ${m.senderId}`);
    check(artistUserIds.has(m.senderId), `${room.id}[${i}]: sender 不是艺人 ${m.senderId}`);
    check(m.senderId !== ME_USER_ID, `${room.id}[${i}]: 含本人消息`);
    check(!NAME_PATTERN.test(m.text ?? ''), `${room.id}[${i}]: 文本含本人昵称`);
    check(!NAME_PATTERN.test(m.translation ?? ''), `${room.id}[${i}]: 译文含本人昵称`);
    check(m.ts >= prev, `${room.id}[${i}]: not sorted (${m.createdAt})`);
    prev = m.ts;
    check(["text", "image", "video", "unknown"].includes(m.type), `${room.id}[${i}]: bad type ${m.type}`);
    if (translationIds.has(m.id)) check(!!m.translation, `${room.id}[${i}]: translation 条目存在但字段未写入`);
  });
  for (const d of days) {
    check(messages[d.index]?.date === d.date, `${room.id}: bad day index ${d.date}`);
  }
  check(!room.firstMessageAt || room.firstMessageAt <= messages[0].createdAt, `${room.id}: firstMessageAt out of range`);
  check(!room.lastMessageAt || room.lastMessageAt >= messages.at(-1).createdAt, `${room.id}: lastMessageAt earlier than last message`);
}

for (const id of translationIds) {
  check(seenIds.has(id), `translations.json: 消息 ${id} 不在数据集中`);
}

check(totalMessages === manifest.counts.messages, `manifest.messages ${manifest.counts.messages} != ${totalMessages}`);
check(totalMessages === stats.totalMessages, `stats.totalMessages mismatch`);
check(rooms.length === manifest.counts.rooms, `manifest.rooms mismatch`);
check(users.length === manifest.counts.users, `manifest.users mismatch`);
check(oshis.length === manifest.counts.oshis, `manifest.oshis mismatch`);
check(media.entries.length === manifest.counts.media, `manifest.media mismatch`);
check(schedules.length === (manifest.counts.schedules ?? 0), `manifest.schedules mismatch`);
check(videos.length === (manifest.counts.videos ?? 0), `manifest.videos mismatch`);

// 日程：归属艺人、按时间升序、封面与媒体清单对得上。
const mediaUrls = new Set(media.entries.map((e: any) => e.url));
let previousStart = "";
for (const s of schedules) {
  check(oshiIds.has(s.oshiId), `schedule ${s.id}: unknown oshi ${s.oshiId}`);
  check(!!s.startAt, `schedule ${s.id}: missing startAt`);
  check(s.startAt >= previousStart, `schedule ${s.id}: not sorted (${s.startAt})`);
  previousStart = s.startAt;
  if (s.coverUrl) check(mediaUrls.has(s.coverUrl), `schedule ${s.id}: cover 不在 media.json`);
  check(!NAME_PATTERN.test(`${s.title ?? ''}${s.note ?? ''}${s.platform ?? ''}`), `schedule ${s.id}: 含本人昵称`);
}

// 视频：海报与字幕都要在；时长要为正。
for (const v of videos) {
  check(oshiIds.has(v.oshiId), `video ${v.id}: unknown oshi ${v.oshiId}`);
  check(!!v.posterUrl, `video ${v.id}: missing poster`);
  if (v.posterUrl) check(mediaUrls.has(v.posterUrl), `video ${v.id}: poster 不在 media.json`);
  check(!!v.subtitleText, `video ${v.id}: missing subtitle text`);
  check((v.durationMs ?? 0) > 0, `video ${v.id}: bad duration ${v.durationMs}`);
}

// 私信：只保留艺人发言。
for (const bucket of prime) {
  check(oshiIds.has(bucket.oshiId), `prime ${bucket.oshiId}: unknown oshi`);
  for (const m of bucket.messages) {
    check(artistUserIds.has(m.senderId), `prime ${bucket.oshiId}: sender 不是艺人 ${m.senderId}`);
    check(!NAME_PATTERN.test(m.text ?? ''), `prime ${bucket.oshiId}: 文本含本人昵称`);
  }
}

// 媒体：不能有任何引用本人 id 的条目。
for (const e of media.entries) {
  check(e.ref !== ME_USER_ID, `media ${e.key}: 引用本人 ${e.ref}`);
}

// 用户表里不能有本人。
check(!users.some((u: any) => u.id === ME_USER_ID), "users.json 含本人");
check(!manifest.counts.primeMessages || prime.length > 0, "manifest.primeMessages 与 prime.json 不一致");

/** 媒体变体在数据集目录的兄弟目录 media-public 下，`path` 自带 `media/` 前缀。 */
const mediaPublicDir = path.join(path.dirname(dir), "media-public");
const keys = new Set<string>();
for (const e of media.entries) {
  check(!keys.has(e.key), `duplicate media key ${e.key}`);
  keys.add(e.key);
  check(e.publicBytes > 0, `media ${e.key} has no public variants`);
  for (const [variant, meta] of Object.entries(e.variants ?? {}) as [string, any][]) {
    const file = path.join(mediaPublicDir, meta.path.replace(/^media\//, ""));
    check(fs.existsSync(file), `media ${e.key}: ${variant} 缺文件 ${meta.path}`);
    if (fs.existsSync(file)) {
      const bytes = fs.statSync(file).size;
      check(bytes === meta.bytes, `media ${e.key}: ${variant} bytes ${bytes} != ${meta.bytes}`);
    }
  }
}

for (const f of manifest.files) {
  const p = path.join(dir, f.path);
  if (!fs.existsSync(p)) {
    errors.push(`manifest file missing: ${f.path}`);
    continue;
  }
  const buf = fs.readFileSync(p);
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  check(buf.length === f.bytes, `${f.path}: bytes mismatch`);
  check(sha === f.sha256, `${f.path}: sha256 mismatch`);
}

if (errors.length) {
  console.error(`校验失败 ${errors.length} 项：`);
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}
console.log(
  `校验通过：${rooms.length} 房间 / ${totalMessages} 消息 / ${users.length} 用户 / ` +
    `${schedules.length} 日程 / ${videos.length} 视频 / ${media.entries.length} 媒体`,
);
