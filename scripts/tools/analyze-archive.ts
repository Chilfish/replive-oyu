/** 统计归档数据形态 + 探测媒体 URL 可用性 */
import * as fs from "node:fs";
import * as path from "node:path";

const root = path.join(__dirname, "../data/dump/2026-11-29-10-03");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const messages = read("chat/messages.json") as any[];
const users = [
  read("account/me.json"),
  ...fs.readdirSync(path.join(root, "users")).filter((d) => !d.endsWith(".json")).map((d) => {
    try {
      return read(`users/${d}/user.json`);
    } catch {
      return null;
    }
  }),
  read("oshis/my-oshis.json")[0]?.user,
  read("oshis/followings.json")[0]?.user,
].filter(Boolean) as any[];

const urls = new Map<string, { kind: string; ref: string }>();
const add = (u: string | undefined, kind: string, ref: string) => {
  if (u && /^https?:/.test(u) && !urls.has(u)) urls.set(u, { kind, ref });
};
for (const m of messages) {
  add(m.imageUrl, "message-image", m.id);
  add(m.videoUrl, "message-video", m.id);
  add(m.videoThumbnailUrl, "message-video-thumb", m.id);
}
for (const u of users) {
  add(u.avatar, "avatar", u.id);
  add(u.background, "background", u.id);
  add(u.avatarUrl, "avatar", u.id);
}
for (const o of [...read("oshis/my-oshis.json"), ...read("oshis/followings.json")]) {
  add(o.avatar, "oshi-avatar", o.id);
}
for (const r of read("chat/prime-rooms.json")) add(r.coverUrl, "prime-cover", r.oshiId);

console.log("unique media urls:", urls.size);
const byHost: Record<string, number> = {};
for (const u of urls.keys()) {
  const h = new URL(u).host;
  byHost[h] = (byHost[h] ?? 0) + 1;
}
console.log("by host:", byHost);

// HEAD 探测
const entries = [...urls.entries()];
const results: any[] = [];
const CONCURRENCY = 8;
let i = 0;
async function worker() {
  while (i < entries.length) {
    const [url, meta] = entries[i++];
    try {
      const res = await fetch(url, { method: "HEAD", redirect: "follow" });
      results.push({
        url,
        kind: meta.kind,
        ref: meta.ref,
        status: res.status,
        contentType: res.headers.get("content-type"),
        length: Number(res.headers.get("content-length") ?? 0),
      });
    } catch (e) {
      results.push({ url, kind: meta.kind, ref: meta.ref, status: 0, error: (e as Error).message });
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

const ok = results.filter((r) => r.status === 200);
const totalBytes = ok.reduce((n, r) => n + (r.length || 0), 0);
const byKind: Record<string, { count: number; bytes: number }> = {};
for (const r of results) {
  byKind[r.kind] ??= { count: 0, bytes: 0 };
  byKind[r.kind].count++;
  if (r.status === 200) byKind[r.kind].bytes += r.length || 0;
}
console.log("HEAD ok:", ok.length, "/", results.length, "total", (totalBytes / 1024 / 1024).toFixed(1), "MB");
console.log("by kind:", byKind);
const bad = results.filter((r) => r.status !== 200);
console.log("bad:", bad.length, bad.slice(0, 5));

const out = path.join(__dirname, "../docs/_analysis/media-report.json");
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), summary: { total: results.length, ok: ok.length, bytes: totalBytes, byKind }, results }, null, 2));
console.log("report ->", out);

// 消息形态统计
const byType: Record<string, number> = {};
const byHour = Array(24).fill(0);
const byWeekday = Array(7).fill(0);
const textLen: number[] = [];
const seenText = new Map<string, number>();
for (const m of messages) {
  byType[m.type] = (byType[m.type] ?? 0) + 1;
  if (m.createdAt) {
    const d = new Date(m.createdAt);
    byHour[d.getUTCHours()]++;
    byWeekday[d.getUTCDay()]++;
  }
  if (m.text) {
    textLen.push([...m.text].length);
    seenText.set(m.text, (seenText.get(m.text) ?? 0) + 1);
  }
}
const days = new Set(messages.map((m) => m.createdAt?.slice(0, 10))).size;
const span = (new Date(messages.at(-1).createdAt).getTime() - new Date(messages[0].createdAt).getTime()) / 86400000;
console.log("types:", byType, "days with messages:", days, "span days:", Math.round(span));
console.log("text length: max", Math.max(...textLen), "avg", Math.round(textLen.reduce((a, b) => a + b, 0) / textLen.length));
console.log("top repeated texts:", [...seenText.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5));
console.log("hour histogram (UTC):", byHour.join(","));
