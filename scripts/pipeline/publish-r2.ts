/**
 * 按 data/publish/upload-manifest.json 把文件上传到 Cloudflare R2。
 * 使用 wrangler r2 object put，逐文件上传；--dry-run 只打印命令。
 *
 * 前置：wrangler login / CLOUDFLARE_API_TOKEN 已配置
 * 用法：bun pipeline/publish-r2.ts --bucket replive-archive [--dry-run] [--limit N] [--no-verify]
 *
 * 上传前逐个核对本地文件的 bytes / sha256 与清单一致；不一致说明数据集重建后没重跑
 * prepare-publish，此时拒绝上传，避免把旧清单对应的文件传到新路径。
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const verify = !args.includes("--no-verify");
const bucket = arg("--bucket");
if (!bucket) {
  console.error("需要 --bucket <R2 bucket 名>");
  process.exit(1);
}
const limit = Number(arg("--limit") ?? 0) || Infinity;

const manifestFile = path.resolve(arg("--manifest") ?? path.join(__dirname, "../data/publish/upload-manifest.json"));
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as {
  prefix: string;
  datasetVersion?: string;
  entries: { key: string; file: string; bytes: number; sha256: string; contentType: string; cacheControl: string }[];
};

const entries = manifest.entries.slice(0, limit);
let done = 0;
let failed = 0;

// 一次收集所有不一致，避免逐条中断。
if (verify) {
  const mismatched: string[] = [];
  for (const e of entries) {
    const file = path.resolve(path.dirname(manifestFile), e.file);
    if (!fs.existsSync(file)) {
      mismatched.push(`${e.key}: 本地文件缺失 ${file}`);
      continue;
    }
    const buf = fs.readFileSync(file);
    const sha = crypto.createHash("sha256").update(buf).digest("hex");
    if (buf.length !== e.bytes) mismatched.push(`${e.key}: bytes ${buf.length} != 清单 ${e.bytes}`);
    else if (sha !== e.sha256) mismatched.push(`${e.key}: sha256 不符`);
  }
  if (mismatched.length) {
    console.error(`清单与磁盘不一致 ${mismatched.length} 项，先重跑 prepare-publish：`);
    for (const line of mismatched.slice(0, 20)) console.error(` - ${line}`);
    if (mismatched.length > 20) console.error(` - …还有 ${mismatched.length - 20} 项`);
    process.exit(1);
  }
}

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
    "--remote",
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
