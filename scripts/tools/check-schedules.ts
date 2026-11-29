import * as fs from "node:fs";
import * as path from "node:path";

const p = path.join(__dirname, "../data/dump/2026-11-29-10-03");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(p, f), "utf8"));
const s = read("oshis/eb450d76-8dbb-48dc-8529-2d6b3708e5bc/schedules.json");
const byYear: Record<string, number> = {};
for (const x of s) byYear[x.startAt?.slice(0, 4) ?? "?"] = (byYear[x.startAt?.slice(0, 4) ?? "?"] ?? 0) + 1;
console.log("per year", byYear);
console.log("oshiId set", [...new Set(s.map((x: any) => x.oshiId))]);
console.log("\nlatest 5:");
for (const x of s.slice().sort((a: any, b: any) => (b.startAt ?? "").localeCompare(a.startAt ?? "")).slice(0, 5)) {
  console.log(x.startAt, x.type, x.title, "|", x.platform, "| creator:", x.creator?.displayName);
}
console.log("\n2025 count", s.filter((x: any) => x.startAt?.startsWith("2025")).length, "2026", s.filter((x: any) => x.startAt?.startsWith("2026")).length);

// videos raw sizes
const rawDir = path.join(p, "raw/LiveService");
for (const f of fs.readdirSync(rawDir).slice(0, 40)) {
  if (/ListUserVideosV2|ListOshiVideos/.test(f) && f.endsWith(".bin")) {
    console.log(f, fs.statSync(path.join(rawDir, f)).size);
  }
}
