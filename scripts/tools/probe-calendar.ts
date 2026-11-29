import * as fs from "node:fs";
import * as path from "node:path";
import { rpc } from "../src/api";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const hex = (s: string) => new Uint8Array(Buffer.from(s.replace(/\s+/g, ""), "hex"));

const cases: [string, string, string][] = [
  ["ListSchedules captured", "/user.v1.CalendarService/ListSchedules", "0a24eb450d76-8dbb-48dc-8529-2d6b3708e5bc".replace(/[^0-9a-f]/g, "")],
];
// 直接复放抓包 base64
const caps = JSON.parse(fs.readFileSync(path.join(__dirname, "../docs/_analysis/endpoints.json"), "utf8"));
for (const e of caps.endpoints) {
  if (!/ListSchedules|ListJoinedSchedules/.test(e.path)) continue;
  for (const s of e.samples.slice(0, 1)) {
    if (!s.requestWire) continue;
    // 从样例里拿不到原始 hex，改用固定的抓包请求
  }
}

async function t(label: string, p: string, body: Uint8Array) {
  try {
    const r = await rpc(p, body, auth);
    console.log(`ok  ${label} ${r.res.bytes.length}B`);
    return r;
  } catch (e) {
    console.log(`ERR ${label} ${(e as Error).message.slice(0, 60)}`);
  }
}

// 抓包中 ListJoinedSchedules 的原始 message（CGQ... 之外的那条）
const joinedExact = hex("08d00f1a0708ea0f100a181a220708ea0f100c1806");
await t("ListJoinedSchedules captured", "/user.v1.CalendarService/ListJoinedSchedules", joinedExact);

// ListSchedules：field1=oshi, field2/3=date, field4=2000, field7=1
const oshi = "eb450d76-8dbb-48dc-8529-2d6b3708e5bc";
const w = (extra7: boolean) => {
  const parts = [`0a24${Buffer.from(oshi).toString("hex")}`, "120708ea0f100a181a", "1a0708ea0f100c1806", "20d00f"];
  if (extra7) parts.push("3801");
  return hex(parts.join(""));
};
const a = await t("ListSchedules f7=1", "/user.v1.CalendarService/ListSchedules", w(true));
const b = await t("ListSchedules f7=0", "/user.v1.CalendarService/ListSchedules", w(false));
if (a) console.log("f7=1 first 80:", Buffer.from(a.res.bytes.subarray(0, 80)).toString("utf8").replace(/[^\x20-\x7e]/g, "·"));
if (b) console.log("f7=0 first 80:", Buffer.from(b.res.bytes.subarray(0, 80)).toString("utf8").replace(/[^\x20-\x7e]/g, "·"));
