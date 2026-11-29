/**
 * 生成 R2 上传清单：把 data/archive/v1（数据集）与 data/archive/media-public（网页素材）
 * 映射成最终的 R2 key，并记录 sha256/bytes/content-type/cache-control。
 *
 * 输出：data/publish/upload-manifest.json
 * 用法：bun pipeline/prepare-publish.ts [--prefix archive] [--dataset-version v1]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const prefix = (arg("--prefix") ?? "archive").replace(/^\/+|\/+$/g, "");
const datasetDir = path.resolve(arg("--dataset") ?? path.join(__dirname, "../data/archive/v1"));
const mediaDir = path.resolve(path.join(__dirname, "../data/archive/media-public"));
const outDir = path.resolve(path.join(__dirname, "../data/publish"));
fs.mkdirSync(outDir, { recursive: true });

const CONTENT_TYPES: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
};

const entries: any[] = [];
function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

function add(file: string, key: string, cacheControl: string) {
  const buf = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  entries.push({
    key,
    file: path.relative(outDir, file).replace(/\\/g, "/"),
    bytes: buf.length,
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    contentType: CONTENT_TYPES[ext] ?? "application/octet-stream",
    cacheControl,
  });
}

for (const file of walk(datasetDir)) {
  const rel = path.relative(datasetDir, file).replace(/\\/g, "/");
  const cache = rel === "manifest.json" ? "public, max-age=300" : "public, max-age=31536000, immutable";
  add(file, `${prefix}/v1/${rel}`, cache);
}
for (const file of walk(mediaDir)) {
  const rel = path.relative(mediaDir, file).replace(/\\/g, "/");
  add(file, `${prefix}/media/${rel}`, "public, max-age=31536000, immutable");
}

const total = entries.reduce((n, e) => n + e.bytes, 0);
const manifest = {
  generatedAt: new Date().toISOString(),
  prefix,
  baseUrlExamples: {
    dataset: `https://<R2_DOMAIN>/${prefix}/v1/manifest.json`,
    media: `https://<R2_DOMAIN>/${prefix}/media/`,
  },
  counts: { files: entries.length, dataset: walk(datasetDir).length, media: walk(mediaDir).length },
  totalBytes: total,
  entries,
};
const file = path.join(outDir, "upload-manifest.json");
fs.writeFileSync(file, JSON.stringify(manifest, null, 2));
console.log(`上传清单: ${file}`);
console.log(`文件 ${entries.length} 个（数据集 ${manifest.counts.dataset} / 媒体 ${manifest.counts.media}），合计 ${(total / 1024 / 1024).toFixed(1)} MB`);
