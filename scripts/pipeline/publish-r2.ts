/**
 * 按 data/publish/upload-manifest.json 把文件上传到 Cloudflare R2。
 * 使用 wrangler r2 object put，逐文件上传；--dry-run 只打印命令。
 *
 * 前置：wrangler login / CLOUDFLARE_API_TOKEN 已配置
 * 用法：bun pipeline/publish-r2.ts --bucket replive-archive [--dry-run] [--limit N]
 */

import * as fs from "node:fs";
import * as path from "node:path";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const bucket = arg("--bucket");
if (!bucket) {
  console.error("需要 --bucket <R2 bucket 名>");
  process.exit(1);
}
const limit = Number(arg("--limit") ?? 0) || Infinity;

const manifestFile = path.resolve(arg("--manifest") ?? path.join(__dirname, "../data/publish/upload-manifest.json"));
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as {
  prefix: string;
  entries: { key: string; file: string; bytes: number; contentType: string; cacheControl: string }[];
};

const entries = manifest.entries.slice(0, limit);
let done = 0;
let failed = 0;

for (const e of entries) {
  const file = path.resolve(path.dirname(manifestFile), e.file);
  if (!fs.existsSync(file)) {
    console.error(`missing file: ${file}`);
    failed++;
    continue;
  }
  const cmd = [
    "wrangler", "r2", "object", "put", `${bucket}/${e.key}`,
    "--file", file,
    "--content-type", e.contentType,
    "--cache-control", e.cacheControl,
  ];
  if (dryRun) {
    console.log(cmd.join(" "));
    done++;
    continue;
  }
  const p = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
  if (p.exitCode !== 0) {
    failed++;
    console.error(`ERR ${e.key}: ${p.stderr.toString().slice(0, 300)}`);
  } else {
    done++;
    if (done % 10 === 0) console.log(`uploaded ${done}/${entries.length}`);
  }
}

console.log(`\n完成：${done} 成功，${failed} 失败`);
if (failed) process.exit(1);
