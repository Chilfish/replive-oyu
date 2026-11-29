/** 全量导出用的落盘器：原始 bin + wire 结构化 json + 业务 json + manifest/索引 */

import * as fs from "node:fs";
import * as path from "node:path";
import { call, type AuthContext, type CallResult } from "./connect";
import { decodeWire, wireToJson, type WireNode } from "./wire";

export interface ManifestEntry {
  seq: number;
  category: string;
  /** RPC 方法名，如 ListChatRooms */
  method: string;
  /** HTTP 方法 GET/POST */
  httpMethod: string;
  path: string;
  description: string;
  requestHex: string;
  status: number;
  bytes: number;
  ok: boolean;
  error?: string;
  files: string[];
}

export interface DumpOptions {
  label?: string;
  method?: "GET" | "POST";
}

export class Dumper {
  readonly root: string;
  readonly entries: ManifestEntry[] = [];
  private seq = 0;
  private structured: { file: string; description: string }[] = [];
  private startedAt = new Date();

  constructor(
    readonly auth: AuthContext,
    root = path.join(__dirname, `../data/dump/${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`),
    private delayMs = 120,
  ) {
    this.root = root;
    fs.mkdirSync(root, { recursive: true });
  }

  private abs(rel: string) {
    const p = path.join(this.root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    return p;
  }

  private async sleep() {
    if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs));
  }

  /** 调接口并保存原始响应；失败只记录不抛 */
  async fetch(
    category: string,
    methodName: string,
    body: Uint8Array,
    description: string,
    opts: DumpOptions = {},
  ): Promise<{ res: CallResult; node: WireNode | null; json: Record<string, unknown> | null }> {
    await this.sleep();
    this.seq++;
    const seq = String(this.seq).padStart(3, "0");
    const base = `raw/${category}/${seq}-${methodName}`;
    const entry: ManifestEntry = {
      seq: this.seq,
      category,
      method: methodName,
      httpMethod: opts.method ?? (body.length ? "POST" : "GET"),
      path: `/user.v1.${category}/${methodName}`,
      description,
      requestHex: Buffer.from(body).toString("hex"),
      status: 0,
      bytes: 0,
      ok: false,
      files: [],
    };

    let res: CallResult;
    try {
      res = await call(entry.path, { auth: this.auth, body, method: opts.method });
    } catch (e) {
      entry.status = 0;
      entry.error = `network: ${(e as Error).message}`;
      this.entries.push(entry);
      console.log(`[${seq}] ERR(net) ${category}.${methodName} — ${(e as Error).message}`);
      return { res: { status: 0, contentType: "", bytes: new Uint8Array(), text: "", ok: false, error: { code: "network", message: entry.error } }, node: null, json: null };
    }
    entry.status = res.status;
    entry.bytes = res.bytes.length;
    entry.ok = res.ok && !res.contentType.includes("json");

    let node: WireNode | null = null;
    let json: Record<string, unknown> | null = null;
    if (res.bytes.length) {
      const binFile = `${base}.bin`;
      fs.writeFileSync(this.abs(binFile), res.bytes);
      entry.files.push(binFile);
      if (entry.ok) {
        node = decodeWire(res.bytes);
        json = wireToJson(node);
        const wireFile = `${base}.wire.json`;
        fs.writeFileSync(this.abs(wireFile), JSON.stringify(json, null, 2));
        entry.files.push(wireFile);
      } else {
        const errFile = `${base}.error.json`;
        fs.writeFileSync(this.abs(errFile), res.text);
        entry.files.push(errFile);
      }
    }
    if (!entry.ok && res.error) entry.error = `${res.error.code}: ${res.error.message}`;
    this.entries.push(entry);
    const mark = entry.ok ? "ok " : `ERR(${res.status})`;
    console.log(`[${seq}] ${mark} ${category}.${methodName} ${res.bytes.length}B — ${description}`);
    return { res, node, json };
  }

  /** 保存业务结构化数据 */
  save(rel: string, data: unknown, description: string) {
    const file = rel.endsWith(".json") ? rel : `${rel}.json`;
    fs.writeFileSync(this.abs(file), JSON.stringify(data, null, 2));
    this.structured.push({ file, description });
    return file;
  }

  /** 写 manifest + INDEX.md */
  finalize(notes: string[] = []) {
    const finishedAt = new Date();
    const manifest = {
      startedAt: this.startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      endpoint: "https://api.replive.com",
      account: {
        userId: this.auth.token ? decodeJwtSafe(this.auth.token)?.rl_uid : undefined,
        note: "个人账号数据，仅本地保存",
      },
      totalRequests: this.entries.length,
      okRequests: this.entries.filter((e) => e.ok).length,
      failedRequests: this.entries.filter((e) => !e.ok).length,
      entries: this.entries,
      structured: this.structured,
    };
    fs.writeFileSync(this.abs("manifest.json"), JSON.stringify(manifest, null, 2));
    fs.writeFileSync(this.abs("INDEX.md"), buildIndexMarkdown(manifest, notes));
    console.log(`\n完成：${this.entries.length} 个请求，${this.entries.filter((e) => !e.ok).length} 个失败`);
    console.log(`目录：${this.root}`);
    return manifest;
  }
}

export interface DumpManifest {
  startedAt: string;
  finishedAt: string;
  endpoint: string;
  account: { userId?: string; note?: string };
  totalRequests: number;
  okRequests: number;
  failedRequests: number;
  entries: ManifestEntry[];
  structured: { file: string; description: string }[];
}

export function buildIndexMarkdown(manifest: DumpManifest, notes: string[] = []): string {
  const lines: string[] = [];
  lines.push(`# Replive 数据导出索引`);
  lines.push("");
  lines.push(`- 导出时间：${manifest.startedAt} → ${manifest.finishedAt}`);
  lines.push(`- 账号 userId：\`${manifest.account.userId ?? "?"}\``);
  lines.push(`- 请求：${manifest.totalRequests} 个，成功 ${manifest.okRequests}，失败 ${manifest.failedRequests}`);
  lines.push("");
  lines.push("目录命名：`raw/<服务>/<序号>-<方法>.bin|.wire.json`；结构化数据按业务分目录（`account/`、`chat/`、`oshis/`、`users/`、`calendar/`）。完整字段说明见 `scripts/docs/03_数据抓取说明.md`。");
  lines.push("");
  if (notes.length) {
    lines.push("## 说明");
    lines.push("");
    for (const n of notes) lines.push(`- ${n}`);
    lines.push("");
  }
  lines.push("## 目录与文件");
  lines.push("");
  lines.push("### 原始响应 `raw/`");
  lines.push("");
  lines.push("每个请求保存为 `<序号>-<方法>.bin`（原始 protobuf 字节）与同名 `.wire.json`（无 schema 的完整字段树）。失败请求保存为 `.error.json`。");
  lines.push("");
  lines.push("| 序号 | 服务.方法 | HTTP | 说明 | 状态 | 字节 | 文件 |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- |");
  for (const e of manifest.entries) {
    const state = e.ok ? "ok" : `ERR ${e.status} ${e.error ?? ""}`;
    lines.push(`| ${e.seq} | \`${e.category}.${e.method}\` | ${e.httpMethod} | ${e.description} | ${state} | ${e.bytes} | ${e.files.map((f) => `\`${f}\``).join("<br>") || "-"} |`);
  }
  lines.push("");
  lines.push("### 结构化数据");
  lines.push("");
  lines.push("| 文件 | 说明 |");
  lines.push("| --- | --- |");
  for (const s of manifest.structured) lines.push(`| \`${s.file}\` | ${s.description} |`);
  lines.push("");
  return lines.join("\n");
}

function decodeJwtSafe(token: string): Record<string, any> | null {
  try {
    return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
