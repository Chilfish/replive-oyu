/**
 * 下载 archive 数据集中引用的全部原始媒体（master 存档）。
 * 签名 URL 会过期，这一步必须在服务关停前跑完。
 *
 * 输入：data/archive/v1/media.json
 * 输出：data/archive/media-originals/<key>.<ext>
 *       data/archive/media-originals/_download.json
 *
 * 用法：bun pipeline/fetch-media.ts [--limit N] [--concurrency 6] [--force]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name: string) => args.includes(name);

const dataset = path.resolve(arg("--dataset") ?? path.join(__dirname, "../data/archive/v1"));
const outDir = path.resolve(arg("--out") ?? path.join(__dirname, "../data/archive/media-originals"));
const concurrency = Number(arg("--concurrency") ?? 6);
const limit = Number(arg("--limit") ?? 0) || Infinity;
const force = flag("--force");

interface MediaEntry {
  key: string;
  url: string;
  kind: string;
  ref: string;
  path: string;
}

const manifest = JSON.parse(fs.readFileSync(path.join(dataset, "media.json"), "utf8")) as { entries: MediaEntry[] };
const indexFile = path.join(outDir, "_download.json");
const done: Record<string, any> = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, "utf8")) : {};
fs.mkdirSync(outDir, { recursive: true });

const queue = manifest.entries.slice(0, limit);
let cursor = 0;
let ok = 0;
let fail = 0;
let bytes = 0;

async function fetchOne(entry: MediaEntry) {
  const target = path.join(outDir, entry.path.replace(/^media\//, ""));
  const prev = done[entry.key];
  if (!force && prev?.ok && fs.existsSync(target) && fs.statSync(target).size === prev.bytes) {
    ok++;
    return;
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(entry.url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = new Uint8Array(await res.arrayBuffer());
      const expected = Number(res.headers.get("content-length") ?? 0);
      if (expected && buf.length !== expected) throw new Error(`size mismatch ${buf.length}/${expected}`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, buf);
      done[entry.key] = {
        ok: true,
        url: entry.url,
        kind: entry.kind,
        ref: entry.ref,
        path: path.relative(outDir, target).replace(/\\/g, "/"),
        bytes: buf.length,
        contentType: res.headers.get("content-type"),
        sha256: crypto.createHash("sha256").update(buf).digest("hex"),
      };
      ok++;
      bytes += buf.length;
      console.log(`ok  ${entry.kind} ${entry.key} ${(buf.length / 1024).toFixed(0)}KB ${entry.url.slice(0, 60)}`);
      return;
    } catch (e) {
      if (attempt === 3) {
        done[entry.key] = { ok: false, url: entry.url, kind: entry.kind, error: (e as Error).message };
        fail++;
        console.log(`ERR ${entry.kind} ${entry.key} ${(e as Error).message}`);
      } else {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }
}

async function worker() {
  while (cursor < queue.length) {
    const entry = queue[cursor++];
    await fetchOne(entry);
    if ((ok + fail) % 10 === 0) fs.writeFileSync(indexFile, JSON.stringify(done, null, 2));
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));
fs.writeFileSync(indexFile, JSON.stringify(done, null, 2));
console.log(`\n完成：ok ${ok} / fail ${fail}，新增 ${(bytes / 1024 / 1024).toFixed(1)} MB`);
console.log("输出:", outDir);
