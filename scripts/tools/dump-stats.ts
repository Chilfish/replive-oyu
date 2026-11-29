import * as fs from "node:fs";
import * as path from "node:path";

const root = path.join(__dirname, "../data/dump/2026-11-29-10-03");
const msgs = JSON.parse(fs.readFileSync(path.join(root, "chat/messages.json"), "utf8"));
const byType: Record<string, number> = {};
for (const m of msgs) byType[m.type] = (byType[m.type] ?? 0) + 1;
const byDay: Record<string, number> = {};
for (const m of msgs) {
  const d = (m.createdAt ?? "").slice(0, 10);
  byDay[d] = (byDay[d] ?? 0) + 1;
}
console.log("messages", msgs.length, "types", byType, "days", Object.keys(byDay).length);
console.log("first", msgs[0]?.createdAt, "last", msgs.at(-1)?.createdAt);
const walk = (dir: string): number => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? walk(path.join(dir, e.name)) : 1), 0);
const size = (dir: string): number => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log("files", walk(root), "size", (size(root) / 1024 / 1024).toFixed(1), "MB");
console.log("raw files", walk(path.join(root, "raw")));
