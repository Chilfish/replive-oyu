import * as fs from "node:fs";
import * as path from "node:path";
import { rpc } from "../src/api";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const oshi = "eb450d76-8dbb-48dc-8529-2d6b3708e5bc";
const date = (y: number, m: number, d: number) => new ProtoWriter().int(1, y).int(2, m).int(3, d).finish();

async function t(label: string, from: [number, number, number], to: [number, number, number], lim = 2000) {
  try {
    const r = await rpc("/user.v1.CalendarService/ListSchedules", new ProtoWriter().string(1, oshi).bytes(2, date(...from)).bytes(3, date(...to)).int(4, lim).finish(), auth);
    console.log(`ok  ${label} ${r.res.bytes.length}B`);
  } catch (e) {
    console.log(`ERR ${label} ${(e as Error).message.slice(0, 40)}`);
  }
}

await t("full year", [2026, 1, 1], [2026, 12, 31]);
await t("6 months", [2026, 1, 1], [2026, 6, 30]);
await t("3 months", [2026, 1, 1], [2026, 3, 31]);
await t("2 months", [2026, 1, 1], [2026, 2, 28]);
await t("45 days", [2026, 1, 1], [2026, 2, 15]);
await t("31 days", [2026, 1, 1], [2026, 1, 31]);
for (const lim of [50, 100, 500, 1000, 2000]) await t(`lim ${lim} 31d`, [2026, 1, 1], [2026, 1, 31], lim);
