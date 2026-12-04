/**
 * 译文流水线：待译清单 → 校验 → 合并 → 只含数据集的发布清单。
 *
 * 用法（在 scripts/ 下）：
 *   bun tools/translate.ts pending --room <roomId> [--dataset v2]
 *   bun tools/translate.ts check [--batches b1,b2] [--dir <dir>]
 *   bun tools/translate.ts merge [--batches b1,b2] [--dir <dir>]
 *   bun tools/translate.ts subset-manifest
 *
 * 中间产物默认落在仓库根的 temp/tr/：
 *   pending.jsonl   {i, id, d, t}      待译清单，i 是合并时的唯一对齐依据
 *   b1.jsonl …      {i, z}             分批译文
 *
 * 说明见 docs/translation.md。
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { arg, datasetPath } from "../pipeline/args";

const ROOT = path.resolve(__dirname, "../..");
const WORK = path.join(ROOT, "temp/tr");
const TRANSLATIONS = path.resolve(__dirname, "../translations.json");
const PUBLISH_MANIFEST = path.resolve(__dirname, "../data/publish/upload-manifest.json");
const DATASET_MANIFEST = path.resolve(__dirname, "../data/publish/upload-manifest-dataset.json");

interface Pending {
  i: number;
  id: string;
  d: string;
  t: string;
}

function readJsonl<T>(file: string): T[] {
  if (!fs.existsSync(file)) throw new Error(`缺少文件：${file}`);
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l, n) => {
      try {
        return JSON.parse(l) as T;
      } catch (e) {
        throw new Error(`${file}:${n + 1} JSON 解析失败：${(e as Error).message}`);
      }
    });
}

function batches(dir: string): string[] {
  const value = arg("--batches");
  if (value) return value.split(",").map((s) => s.trim()).filter(Boolean);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^b\d+\.jsonl$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
    .map((f) => f.replace(/\.jsonl$/, ""));
}

function workDir(): string {
  return path.resolve(arg("--dir") ?? WORK);
}

/** 列出仍缺译文的文本消息。 */
function pending() {
  const roomId = arg("--room");
  if (!roomId) throw new Error("需要 --room <roomId>（从 rooms.json 取）");
  const dir = datasetPath(arg("--dataset"), "v2");
  const messages = JSON.parse(fs.readFileSync(path.join(dir, "rooms", roomId, "messages.json"), "utf8"));
  const existing: Record<string, string> = fs.existsSync(TRANSLATIONS)
    ? JSON.parse(fs.readFileSync(TRANSLATIONS, "utf8"))
    : {};

  const list = messages.filter((m: any) => m.type === "text" && m.text && !existing[m.id]);
  fs.mkdirSync(workDir(), { recursive: true });
  const file = path.join(workDir(), "pending.jsonl");
  fs.writeFileSync(
    file,
    list.map((m: any, i: number) => JSON.stringify({ i: i + 1, id: m.id, d: m.date, t: m.text })).join("\n") + "\n",
  );
  const chars = list.reduce((n: number, m: any) => n + m.text.length, 0);
  console.log(`待译 ${list.length} 条，共 ${chars} 字 → ${file}`);
}

/** 校验译文覆盖：缺号、重复、空译文。 */
function check() {
  const dir = workDir();
  const list = readJsonl<Pending>(path.join(dir, "pending.jsonl"));
  const seen = new Map<number, string>();
  const problems: string[] = [];

  for (const name of batches(dir)) {
    readJsonl<{ i: number; z: string }>(path.join(dir, `${name}.jsonl`)).forEach((o, n) => {
      if (typeof o.i !== "number") problems.push(`${name}:${n + 1} 缺 i`);
      if (typeof o.z !== "string" || !o.z.trim()) problems.push(`${name}:${n + 1} (i=${o.i}) 译文为空`);
      if (seen.has(o.i)) problems.push(`i=${o.i} 重复`);
      seen.set(o.i, o.z);
    });
  }

  const missing = list.filter((p) => !seen.has(p.i)).map((p) => p.i);
  const extra = [...seen.keys()].filter((i) => i < 1 || i > list.length);
  if (missing.length) problems.push(`缺少 i：${missing.join(", ")}`);
  if (extra.length) problems.push(`多余 i：${extra.join(", ")}`);

  // 整句没翻的症状：去掉引号与括注后仍有假名
  const kana = /[\u3040-\u30ff]/;
  const suspects = list
    .map((p) => ({ p, z: seen.get(p.i) }))
    .filter(({ z }) => z && kana.test(z.replace(/「[^」]*」/g, "").replace(/（[^）]*）/g, "")))
    .map(({ p, z }) => `i=${p.i}：${z!.replace(/\n/g, " ⏎ ").slice(0, 70)}`);

  console.log(`覆盖 ${seen.size}/${list.length}`);
  if (problems.length) {
    console.error(`问题 ${problems.length} 项：`);
    for (const p of problems) console.error(" -", p);
    process.exit(1);
  }
  console.log("结构校验通过");
  if (suspects.length) {
    console.log(`\n含残留假名 ${suspects.length} 条（专名属正常，重点看整句没翻的）：`);
    for (const s of suspects) console.log(" -", s);
  }
}

/** 合并进 translations.json；已有条目（人工校对过的）不覆盖。 */
function merge() {
  const dir = workDir();
  const list = readJsonl<Pending>(path.join(dir, "pending.jsonl"));
  const byIndex = new Map(list.map((p) => [p.i, p]));

  const translated = new Map<number, string>();
  for (const name of batches(dir)) {
    for (const o of readJsonl<{ i: number; z: string }>(path.join(dir, `${name}.jsonl`))) translated.set(o.i, o.z);
  }

  const out: Record<string, string> = fs.existsSync(TRANSLATIONS)
    ? JSON.parse(fs.readFileSync(TRANSLATIONS, "utf8"))
    : {};
  const before = Object.keys(out).length;
  let added = 0;
  let skipped = 0;

  for (const [i, z] of translated) {
    const p = byIndex.get(i);
    if (!p) throw new Error(`i=${i} 在 pending.jsonl 里没有对应消息`);
    if (out[p.id]) {
      skipped++;
      continue;
    }
    out[p.id] = z;
    added++;
  }

  const order = new Map(list.map((p) => [p.id, p.i]));
  const sorted = Object.fromEntries(
    Object.keys(out)
      .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
      .map((k) => [k, out[k]]),
  );
  fs.writeFileSync(TRANSLATIONS, JSON.stringify(sorted, null, 2) + "\n");
  console.log(`原有 ${before} 条，新增 ${added} 条，跳过已存在 ${skipped} 条，总计 ${Object.keys(sorted).length} 条`);
  console.log("下一步：bun pipeline/build-dataset.ts --out v2 && bun pipeline/verify-dataset.ts v2");
}

/**
 * 术语与体例闸门：扫全量译文，命中即失败。
 * 词表是「已经踩过的坑」，新增错译复盘后补进来。
 */
function lint() {
  const tr = JSON.parse(fs.readFileSync(TRANSLATIONS, "utf8")) as Record<string, string>;
  const rules: { name: string; test: (z: string) => boolean; hint: string }[] = [
    { name: "占位符泄漏", test: (z) => /Chilfish/i.test(z), hint: "○○さん 占位符被写成真名" },
    { name: "繁体字", test: (z) => /[裡們麼這說時會對於個從來說為與國學實現發開關點樣種經過還進頭覺東車問間讓給見話語讀寫買賣錢聽聲邊區醫藥衛務員團氣電網線認識記憶習]/.test(z), hint: "简繁混用" },
    { name: "〜的状态", test: (z) => /(?<!在)的状态/.test(z), hint: "になっている 直译（「现在的状态」属正常）" },
    { name: "なう 语序", test: (z) => /[\u4e00-\u9fa5]$/.test(z) && /现在$/.test(z) && !/^现在/.test(z), hint: "なう 应前置「现在正在…」" },
    { name: "爆裂地", test: (z) => /爆裂/.test(z), hint: "爆裂=超/非常" },
    { name: "整体/推拿", test: (z) => /整体/.test(z), hint: "整体（せいたい）=推拿/正骨" },
    { name: "寄衣处", test: (z) => /寄衣处/.test(z), hint: "クローク=寄存处" },
    { name: "糖质", test: (z) => /糖质/.test(z), hint: "糖質=糖分/碳水" },
    { name: "确定申告", test: (z) => /确定申告/.test(z), hint: "確定申告=个税申报" },
    { name: "拘束时间", test: (z) => /拘束时间/.test(z), hint: "拘束時間=在场时间" },
    { name: "本篇", test: (z) => /本篇/.test(z), hint: "本編=正式环节/正片" },
    { name: "收录", test: (z) => /收录/.test(z), hint: "収録=录制" },
    { name: "台本", test: (z) => /台本/.test(z), hint: "台本=剧本" },
    { name: "初心者", test: (z) => /初心者/.test(z), hint: "初心者=新手" },
    { name: "哈皮", test: (z) => /哈皮/.test(z), hint: "ハピ=开心" },
    { name: "小悠玲凤", test: (z) => /小悠玲凤/.test(z), hint: "おゆれお 保留原文" },
    { name: "小悠啾啾", test: (z) => /小悠啾啾/.test(z), hint: "おゆちゅーぶ 保留原文" },
    { name: "咕噜米库", test: (z) => /咕噜米库/.test(z), hint: "グルミク 保留原文" },
  ];
  const problems: string[] = [];
  for (const [id, z] of Object.entries(tr)) {
    for (const r of rules) {
      if (r.test(z)) problems.push(`${id.slice(0, 8)} ${r.name}：${r.hint}`);
    }
  }
  if (problems.length) {
    console.error(`术语闸门失败 ${problems.length} 项：`);
    for (const p of problems) console.error(" -", p);
    process.exit(1);
  }
  console.log(`术语闸门通过（${Object.keys(tr).length} 条）`);
}

/** 只含数据集的发布清单，manifest.json 排最后。 */
function subsetManifest() {
  const m = JSON.parse(fs.readFileSync(PUBLISH_MANIFEST, "utf8"));
  const prefix = `${m.prefix}/${m.datasetVersion}/`;
  const dataset = m.entries.filter((e: any) => e.key.startsWith(prefix));
  const body = dataset.filter((e: any) => !e.key.endsWith("/manifest.json"));
  const tail = dataset.filter((e: any) => e.key.endsWith("/manifest.json"));
  const entries = [...body, ...tail];
  const out = {
    ...m,
    entries,
    counts: { files: entries.length, dataset: entries.length, media: 0 },
    totalBytes: entries.reduce((n: number, e: any) => n + e.bytes, 0),
  };
  fs.writeFileSync(DATASET_MANIFEST, JSON.stringify(out, null, 2));
  console.log(`写出 ${DATASET_MANIFEST}：${entries.length} 个对象，${(out.totalBytes / 1024).toFixed(1)} KB`);
}

const command = process.argv[2];
switch (command) {
  case "pending":
    pending();
    break;
  case "check":
    check();
    break;
  case "merge":
    merge();
    break;
  case "lint":
    lint();
    break;
  case "subset-manifest":
    subsetManifest();
    break;
  default:
    console.log(
      [
        "用法: bun tools/translate.ts <command>",
        "  pending --room <roomId> [--dataset v2]",
        "  check [--batches b1,b2] [--dir <dir>]",
        "  merge [--batches b1,b2] [--dir <dir>]",
        "  lint        术语与体例闸门（扫全量译文）",
        "  subset-manifest",
      ].join("\n"),
    );
}
