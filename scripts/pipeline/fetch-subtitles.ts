/**
 * 下载直播视频的字幕（.vtt）并转成纯文本，供数据集与全文检索使用。
 * mp4 与 gif 的签名地址已失效（403），字幕仍在 app-static 上，可离线归档。
 *
 * 输入：data/dump/<timestamp>/oshis/<oshiId>/videos.json
 * 输出：data/archive/subtitles.json   videoId -> 纯文本（按字幕块换行合并）
 *
 * 用法：bun pipeline/fetch-subtitles.ts [--dump <dir>] [--force]
 */

import * as fs from "node:fs";
import * as path from "node:path";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const force = args.includes("--force");

const dumpRoot = path.join(__dirname, "../data/dump");
const dump = path.resolve(
  arg("--dump") ??
    fs
      .readdirSync(dumpRoot)
      .map((d) => path.join(dumpRoot, d))
      .filter((p) => fs.existsSync(path.join(p, "manifest.json")))
      .sort()
      .pop()!,
);
const outFile = path.join(__dirname, "../data/archive/subtitles.json");
const previous: Record<string, string> = !force && fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, "utf8")) : {};
const result: Record<string, string> = { ...previous };

/** WebVTT 去时间轴、去序号、去内联标签，保留台词顺序。 */
function vttToText(vtt: string): string {
  const lines = vtt.replace(/^﻿/, "").split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed === "WEBVTT" || trimmed.startsWith("NOTE")) continue;
    if (/^\d+$/.test(trimmed)) continue;
    if (trimmed.includes("-->")) continue;
    out.push(trimmed.replace(/<[^>]+>/g, ""));
  }
  // 相邻重复行（部分字幕同时写出滚动行）只保留一次
  return out.filter((line, index) => line !== out[index - 1]).join("\n");
}

const videos: { id: string; oshiId: string; subtitleUrl?: string }[] = [];
for (const dir of fs.readdirSync(path.join(dump, "oshis"), { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const file = path.join(dump, "oshis", dir.name, "videos.json");
  if (!fs.existsSync(file)) continue;
  const list = JSON.parse(fs.readFileSync(file, "utf8")) as any[];
  for (const v of list) if (v.id) videos.push({ id: v.id, oshiId: dir.name, subtitleUrl: v.subtitleUrl });
}

let ok = 0;
let fail = 0;
for (const video of videos) {
  if (!video.subtitleUrl) continue;
  if (result[video.id]) {
    ok++;
    continue;
  }
  try {
    const res = await fetch(video.subtitleUrl, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = vttToText(await res.text());
    if (!text.trim()) throw new Error("empty subtitle");
    result[video.id] = text;
    ok++;
  } catch (error) {
    fail++;
    console.log(`ERR ${video.id} ${(error as Error).message}`);
  }
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(result, null, 2));
console.log(`字幕完成：ok ${ok} / fail ${fail}，输出 ${Object.keys(result).length} 条 -> ${outFile}`);
