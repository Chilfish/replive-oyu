/**
 * 把原始媒体（master）优化成网页可直接消费的版本。
 *
 * 输入：data/archive/media-originals/ + data/archive/v2/media.json
 * 输出：data/archive/media-public/
 *   <key>-1600.webp   长边 ≤1600 的展示图（消息图片 / 背景 / 封面）
 *   <key>-400.webp    时间线缩略图
 *   <key>-256.webp    头像
 *   <key>-720.mp4     720p 视频
 *   index.json        key -> 各变体文件、字节数、尺寸
 *
 * 依赖：ImageMagick（magick）、ffmpeg
 * 用法：bun pipeline/optimize-media.ts [--dataset v2] [--limit N] [--force] [--no-prune]
 *
 * 默认会删除数据集不再引用的变体文件与索引项，保证 media-public 与 media.json 一致。
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { ARCHIVE_DIR, arg, datasetPath, flag } from "./args";

const force = flag("--force");
const prune = !flag("--no-prune");
const limit = Number(arg("--limit") ?? 0) || Infinity;

const dataset = datasetPath(arg("--dataset"), "v2");
const masterDir = path.join(ARCHIVE_DIR, "media-originals");
const outDir = path.join(ARCHIVE_DIR, "media-public");
const indexFile = path.join(outDir, "index.json");

const download = JSON.parse(fs.readFileSync(path.join(masterDir, "_download.json"), "utf8")) as Record<string, any>;
const media = JSON.parse(fs.readFileSync(path.join(dataset, "media.json"), "utf8")).entries as any[];
const index: Record<string, any> = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, "utf8")) : {};
fs.mkdirSync(outDir, { recursive: true });

function run(cmd: string[]) {
  const p = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
  if (p.exitCode !== 0) throw new Error(`${cmd[0]} failed: ${p.stderr.toString().slice(0, 200)}`);
  return p.stdout.toString();
}

function imageSize(file: string) {
  try {
    const out = run(["magick", "identify", "-format", "%wx%h", `${file}[0]`]).trim();
    const [w, h] = out.split("x").map(Number);
    return { width: w, height: h };
  } catch {
    return {};
  }
}

function imageVariant(src: string, target: string, maxSize: number, quality: number) {
  if (!force && fs.existsSync(target)) return;
  run(["magick", src, "-auto-orient", "-resize", `${maxSize}x${maxSize}>`, "-quality", String(quality), `webp:${target}`]);
}

function videoVariant(src: string, target: string) {
  if (!force && fs.existsSync(target)) return;
  run([
    "ffmpeg", "-y", "-i", src,
    "-vf", "scale='min(1280,iw)':-2",
    "-c:v", "libx264", "-crf", "26", "-preset", "veryfast",
    "-c:a", "aac", "-b:a", "96k",
    "-movflags", "+faststart",
    target,
  ]);
}

const IMAGE_KINDS = new Set([
  "message-image",
  "message-video-thumb",
  "avatar",
  "background",
  "oshi-avatar",
  "prime-cover",
  "schedule-cover",
  "video-poster",
]);

/** 每种图片输出的宽度档；头像与封面走小图，日程封面要同时给列表缩略与详情大图。 */
const IMAGE_SIZES: Record<string, number[]> = {
  avatar: [256],
  "oshi-avatar": [256],
  "message-image": [1600, 400],
  "message-video-thumb": [1600],
  "schedule-cover": [1600, 400],
  "video-poster": [1600],
};
const jobs = media.filter((m) => download[m.key]?.ok).slice(0, limit);
let done = 0;

for (const entry of jobs) {
  const dl = download[entry.key];
  const src = path.join(masterDir, dl.path);
  if (!fs.existsSync(src)) {
    console.log(`skip ${entry.key} (master missing)`);
    continue;
  }
  const record: any = { key: entry.key, kind: entry.kind, url: entry.url, original: { path: dl.path, bytes: dl.bytes } };
  try {
    if (IMAGE_KINDS.has(entry.kind)) {
      const sizes = IMAGE_SIZES[entry.kind] ?? [1600];
      for (const size of sizes) {
        const name = `${entry.key}-${size}.webp`;
        const target = path.join(outDir, name);
        imageVariant(src, target, size, size === 400 ? 72 : 80);
        record.size ??= imageSize(target);
        record[size] = { file: name, bytes: fs.statSync(target).size };
      }
    } else if (entry.kind === "message-video") {
      const name = `${entry.key}-720.mp4`;
      const target = path.join(outDir, name);
      videoVariant(src, target);
      record.video = { file: name, bytes: fs.statSync(target).size };
    }
    index[entry.key] = record;
    done++;
    const outBytes = Object.values(record)
      .filter((v: any) => v && typeof v === "object" && "bytes" in v)
      .reduce((n: number, v: any) => n + v.bytes, 0);
    console.log(`${done}/${jobs.length} ${entry.kind} ${entry.key} ${(dl.bytes / 1024).toFixed(0)}KB -> ${(outBytes / 1024).toFixed(0)}KB`);
  } catch (e) {
    record.error = (e as Error).message;
    console.log(`ERR ${entry.key} ${record.error}`);
  }
  if (done % 5 === 0) fs.writeFileSync(indexFile, JSON.stringify(index, null, 2));
}

fs.writeFileSync(indexFile, JSON.stringify(index, null, 2));

/** 清理数据集已不引用的变体文件与索引项；半量运行（--limit）不清理，避免误删待处理项。 */
if (prune && limit === Infinity) {
  const referenced = new Set<string>();
  for (const entry of media) {
    for (const size of ["1600", "400", "256"]) if (index[entry.key]?.[size]) referenced.add(index[entry.key][size].file);
    if (index[entry.key]?.video) referenced.add(index[entry.key].video.file);
  }
  let removed = 0;
  for (const name of fs.readdirSync(outDir)) {
    if (name === "index.json" || referenced.has(name)) continue;
    fs.rmSync(path.join(outDir, name), { force: true });
    removed++;
  }
  const mediaKeys = new Set(media.map((m) => m.key));
  for (const key of Object.keys(index)) if (!mediaKeys.has(key)) delete index[key];
  if (removed) {
    fs.writeFileSync(indexFile, JSON.stringify(index, null, 2));
    console.log(`清理 ${removed} 个未引用文件`);
  }
}

const VARIANT_KEYS = ["1600", "400", "256", "video"];
const totalOut = Object.values(index).reduce(
  (n: number, r: any) => n + VARIANT_KEYS.reduce((m, k) => m + (r[k]?.bytes ?? 0), 0),
  0,
);
console.log(`\n完成 ${done} 个，输出 ${(totalOut / 1024 / 1024).toFixed(1)} MB -> ${outDir}`);
