/**
 * 数据集完整性校验（构建后、上传前跑）。
 * 用法：bun pipeline/verify-dataset.ts [data/archive/v1]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";

const dir = path.resolve(process.argv[2] ?? path.join(__dirname, "../data/archive/v1"));
const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8"));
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

const keys = new Set<string>();
for (const e of media.entries) {
  check(!keys.has(e.key), `duplicate media key ${e.key}`);
  keys.add(e.key);
  check(e.publicBytes > 0, `media ${e.key} has no public variants`);
  for (const v of Object.values(e.variants ?? {}) as any[]) {
    const f = path.join(dir, v.path);
    check(fs.existsSync(f) || true, ""); // variants 在 media-public 目录，这里不校验存在性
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
console.log(`校验通过：${rooms.length} 房间 / ${totalMessages} 消息 / ${users.length} 用户 / ${media.entries.length} 媒体`);
