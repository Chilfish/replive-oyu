/**
 * 从已有的 manifest.json 重建 INDEX.md（不重发请求）。
 * 同时兼容旧 manifest：method 字段为 GET/POST 时，从 path 还原 RPC 方法名。
 *
 * 用法：bun tools/reindex-dump.ts [dump 目录]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { buildIndexMarkdown, type DumpManifest } from "../src/dump";

const dumpRoot = path.join(__dirname, "../data/dump");
const dir = process.argv[2]
  ? path.resolve(process.argv[2])
  : fs
      .readdirSync(dumpRoot)
      .map((d) => path.join(dumpRoot, d))
      .filter((p) => fs.existsSync(path.join(p, "manifest.json")))
      .sort()
      .pop()!;

const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")) as DumpManifest;
for (const e of manifest.entries) {
  if (e.method === "GET" || e.method === "POST") {
    e.httpMethod = e.method;
    e.method = e.path.split("/").pop() ?? e.method;
  }
  if (!e.httpMethod) e.httpMethod = "GET";
}
fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));

const notes = [
  "原始响应在 `raw/`，文件名带全局序号，序号与 `manifest.json`、本文件表格一一对应。",
  "`.wire.json` 是无 schema 的完整字段树：同字段号出现多次会合并成数组，bytes 以 base64 保存。",
  "业务目录下的 `.json` 是映射后的结构化数据，字段名来自 `docs/proto/replive.proto` 的推断命名。",
  "`chat/messages.json` 已按时间升序、按消息 ID 去重。",
  "`users/` 是按 `<userId>/` 分目录；同一个人可能同时出现在 `oshis/<oshiId>/`（艺人视角）。",
];
fs.writeFileSync(path.join(dir, "INDEX.md"), buildIndexMarkdown(manifest, notes));
console.log("重建索引完成:", path.join(dir, "INDEX.md"));
console.log("条目:", manifest.entries.length, "结构化文件:", manifest.structured.length);
