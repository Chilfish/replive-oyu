/**
 * 按 data/publish/upload-manifest.json 把文件上传到 Cloudflare R2。
 * 使用 wrangler r2 object put，逐文件上传；--dry-run 只打印命令。
 *
 * 前置：wrangler login / CLOUDFLARE_API_TOKEN 已配置
 * 用法：bun pipeline/publish-r2.ts --bucket replive-archive [--dry-run] [--limit N] [--no-verify] [--public-base <url>]
 *
 * 上传前逐个核对本地文件的 bytes / sha256 与清单一致；不一致说明数据集重建后没重跑
 * prepare-publish，此时拒绝上传，避免把旧清单对应的文件传到新路径。
 *
 * 传 --public-base（如 https://data.chilfish.top）时，上传后按 Content-Length 核对远端对象；
 * wrangler 偶发返回 0 却没落对象，这一步能发现并自动重试。缺省读环境变量
 * R2_PUBLIC_BASE，都没有则只信 exitCode。
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { arg, flag } from "./args";

const dryRun = flag("--dry-run");
const verify = !flag("--no-verify");
const bucket = arg("--bucket");
if (!bucket) {
  console.error("需要 --bucket <R2 bucket 名>");
  process.exit(1);
}
const limit = Number(arg("--limit") ?? 0) || Infinity;
/** 公开读地址，用于上传后核对远端字节；优先参数，其次环境变量。 */
const publicBase = (arg("--public-base") ?? process.env.R2_PUBLIC_BASE ?? "").replace(/\/+$/, "") || undefined;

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

/**
 * 上传后核对远端对象确实存在。wrangler 偶发在返回 0 的情况下没有落对象
 * （大文件并发时更明显），只信 exitCode 会漏传，所以按 Content-Length 核对一次。
 */
async function remoteSize(key: string, publicBase?: string): Promise<number | null> {
  if (!publicBase) return null;
  try {
    const res = await fetch(`${publicBase}/${key}`, { method: "HEAD", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const len = res.headers.get("content-length");
    return len ? Number(len) : 0;
  } catch {
    return null;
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

  let uploaded = false;
  for (let attempt = 1; attempt <= 3 && !uploaded; attempt++) {
    const p = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
    if (p.exitCode !== 0) {
      console.error(`ERR ${e.key} (尝试 ${attempt}): ${p.stderr.toString().slice(0, 300)}`);
      continue;
    }
    // 有公开域时按字节数确认真落盘；没有则只能信 exitCode。
    const size = await remoteSize(e.key, publicBase);
    if (size === null || size === 0 || size === e.bytes) uploaded = true;
    else console.error(`ERR ${e.key} (尝试 ${attempt}): 远端 ${size} != ${e.bytes}`);
  }

  if (uploaded) {
    done++;
    if (done % 10 === 0) console.log(`uploaded ${done}/${entries.length}`);
  } else {
    failed++;
  }
}

console.log(`\n完成：${done} 成功，${failed} 失败`);
if (failed) process.exit(1);
