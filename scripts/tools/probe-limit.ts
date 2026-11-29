import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";
import { decodeWire } from "../src/wire";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
for (const lim of [200, 500, 1000]) {
  const r = await call("/user.v1.ChatService/ListChatMessagesOfJoinedChatRooms", {
    auth,
    body: new ProtoWriter().int(1, lim).int(5, 1).finish(),
    method: "POST",
  });
  const n = decodeWire(r.bytes);
  console.log("limit", lim, "->", r.status, n.fields.filter((f) => f.field === 1).length, "msgs");
}
