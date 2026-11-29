import * as fs from "node:fs";
import * as path from "node:path";
import { rpc } from "../src/api";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const oshi = "eb450d76-8dbb-48dc-8529-2d6b3708e5bc";
const date = (y: number, m: number, d: number) => new ProtoWriter().int(1, y).int(2, m).int(3, d).finish();

async function t(label: string, path: string, w: ProtoWriter) {
  try {
    const r = await rpc(path, w.finish(), auth);
    console.log(`ok  ${label} ${r.res.bytes.length}B`);
  } catch (e) {
    console.log(`ERR ${label} ${(e as Error).message.slice(0, 60)}`);
  }
}

for (const lim of [100, 200, 500, 1000]) await t(`ListChatRooms ${lim}`, "/user.v1.ChatService/ListChatRooms", new ProtoWriter().int(1, lim));
for (const lim of [100, 500, 2000, 5000]) await t(`ListSchedules ${lim}`, "/user.v1.CalendarService/ListSchedules", new ProtoWriter().string(1, oshi).bytes(2, date(2026, 1, 1)).bytes(3, date(2026, 12, 31)).int(4, lim));
for (const lim of [100, 500, 2000]) await t(`ListJoined ${lim}`, "/user.v1.CalendarService/ListJoinedSchedules", new ProtoWriter().int(1, lim).bytes(3, date(2026, 1, 1)).bytes(4, date(2026, 12, 31)));
for (const lim of [100, 500]) await t(`ListUserVideosV2 ${lim}`, "/user.v1.LiveService/ListUserVideosV2", new ProtoWriter().string(1, "fa1337dd-b0f1-4e34-a37e-222fb584703f").int(2, lim));
for (const lim of [100, 500]) await t(`ListOshiVideos ${lim}`, "/user.v1.LiveService/ListOshiVideos", new ProtoWriter().string(1, oshi).int(2, lim));
