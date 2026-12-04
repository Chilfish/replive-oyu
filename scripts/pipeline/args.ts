/**
 * 流水线脚本共用的参数与路径解析。
 *
 * 版本类参数支持简写：`--dataset v2` 等价于 `--dataset scripts/data/archive/v2`，
 * 与 cwd 无关；其余相对路径按 cwd 解析，绝对路径原样使用。
 */

import * as fs from "node:fs";
import * as path from "node:path";

export const args = process.argv.slice(2);

export function arg(name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

export function flag(name: string): boolean {
  return args.includes(name);
}

/** 数据集根目录：scripts/data/archive。 */
export const ARCHIVE_DIR = path.resolve(__dirname, "../data/archive");

/** 抓取产物根目录：scripts/data/dump。 */
export const DUMP_DIR = path.resolve(__dirname, "../data/dump");

/** 解析数据集目录，缺省为 `fallback`（如 `v2`）。 */
export function datasetPath(value: string | undefined, fallback: string): string {
  const raw = value ?? fallback;
  return /^v\d+$/.test(raw) ? path.join(ARCHIVE_DIR, raw) : path.resolve(raw);
}

/** 解析其它输出目录，缺省为 `ARCHIVE_DIR/<name>`。 */
export function archivePath(value: string | undefined, name: string): string {
  return value ? path.resolve(value) : path.join(ARCHIVE_DIR, name);
}

/** 最近一次完整抓取（含 manifest.json）的目录。 */
export function latestDump(root = DUMP_DIR): string {
  const latest = fs
    .readdirSync(root)
    .map((d) => path.join(root, d))
    .filter((p) => fs.existsSync(path.join(p, "manifest.json")))
    .sort()
    .at(-1);
  if (!latest) throw new Error(`没有可用的 dump：${root}`);
  return latest;
}
