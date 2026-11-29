import * as fs from "node:fs";
import * as path from "node:path";

const p = path.join(__dirname, "../data/dump/2026-11-29-10-03");
const read = (f: string) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(p, f), "utf8"));
  } catch {
    return null;
  }
};
const m = read("chat/messages.json") ?? [];
console.log("messages", m.length, "range", m[0]?.createdAt, "→", m[m.length - 1]?.createdAt);
console.log("prime messages", (read("chat/prime-messages.json") ?? []).length);
const oshi = "eb450d76-8dbb-48dc-8529-2d6b3708e5bc";
const s = read(`oshis/${oshi}/schedules.json`) ?? [];
console.log("西尾 schedules", s.length, "range", s.map((x: any) => x.startAt).sort()[0], "→", s.map((x: any) => x.startAt).sort().pop());
console.log("schedule types", s.reduce((acc: any, x: any) => ((acc[x.type] = (acc[x.type] ?? 0) + 1), acc), {}));
console.log("西尾 videos", (read(`oshis/${oshi}/videos.json`) ?? []).length);
const uid = "844f3a16-4b17-4d6f-93cf-0244c1bacb6a";
console.log("西尾 user videos", (read(`users/${uid}/videos.json`) ?? []).length);
console.log("西尾 fans", (read(`users/${uid}/followed-users.json`) ?? []).length);
console.log("joined schedules", (read("calendar/joined-schedules.json") ?? []).length);
console.log("users index", (read("users/index.json") ?? []).length);
console.log("\nfiles:", fs.readdirSync(p));
