import * as fs from "node:fs";
import * as path from "node:path";
import { rpc } from "../src/api";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const oshi = "eb450d76-8dbb-48dc-8529-2d6b3708e5bc";
const date = (d: Date) => new ProtoWriter().int(1, d.getUTCFullYear()).int(2, d.getUTCMonth() + 1).int(3, d.getUTCDate()).finish();

const start = Date.UTC(2026, 0, 1);
for (const days of [60, 70, 80, 85, 88, 89, 90]) {
  const from = new Date(start);
  const to = new Date(start + (days - 1) * 86400000);
  try {
    const r = await rpc("/user.v1.CalendarService/ListSchedules", new ProtoWriter().string(1, oshi).bytes(2, date(from)).bytes(3, date(to)).int(4, 2000).finish(), auth);
    console.log(`ok  ${days} days (${from.toISOString().slice(0, 10)}~${to.toISOString().slice(0, 10)}) ${r.res.bytes.length}B`);
  } catch (e) {
    console.log(`ERR ${days} days ${(e as Error).message.slice(0, 30)}`);
  }
}
