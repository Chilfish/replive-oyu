/**
 * 实测 ChatService：拉房间列表、再按房间拉消息，观察分页/过滤字段。
 * 用法：bun tools/probe-chat.ts
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";
import { decodeWire, renderWire, type WireNode } from "../src/wire";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));

function fields(node: WireNode, n: number) {
  return node.fields.filter((f) => f.field === n);
}
function str(node: WireNode | null, n: number) {
  const f = node?.fields.find((x) => x.field === n && typeof x.value === "string");
  return f ? (f.value as string) : undefined;
}

async function probe(label: string, servicePath: string, body: Uint8Array) {
  const res = await call(servicePath, { auth, body, method: body.length ? "POST" : "GET" });
  console.log(`\n=== ${label}  status=${res.status} bytes=${res.bytes.length} ${res.error ? JSON.stringify(res.error) : ""}`);
  if (!res.bytes.length) return null;
  const node = decodeWire(res.bytes);
  if (!node.complete) console.log("!! incomplete", node.error);
  return node;
}

const roomsNode = await probe("ListChatRooms(20)", "/user.v1.ChatService/ListChatRooms", new ProtoWriter().int(1, 20).finish());
if (roomsNode) {
  console.log(renderWire(roomsNode).split("\n").slice(0, 40).join("\n"));
  const roomMsgs = fields(roomsNode, 1);
  console.log(`\n房间数: ${roomMsgs.length}`);
  const roomIds: string[] = [];
  for (const m of roomMsgs) {
    const mm = m.value as WireNode;
    const roomId = str(mm, 2);
    const owner = mm.fields.find((f) => f.field === 3)?.value as WireNode | undefined;
    console.log(`- room=${roomId} owner=${str(owner ?? null, 3)} unread=${mm.fields.find((f) => f.field === 4)?.value} `);
    if (roomId) roomIds.push(roomId);
  }

  // 用第一个房间试消息接口
  for (const roomId of roomIds.slice(0, 2)) {
    const combos: { label: string; body: Uint8Array }[] = [
      { label: "limit100+room", body: new ProtoWriter().int(1, 100).string(2, roomId).finish() },
      { label: "limit100+room+f5=1", body: new ProtoWriter().int(1, 100).string(2, roomId).int(5, 1).finish() },
      { label: "room only", body: new ProtoWriter().string(2, roomId).finish() },
      { label: "limit100+f5=1", body: new ProtoWriter().int(1, 100).int(5, 1).finish() },
      { label: "limit1000+room", body: new ProtoWriter().int(1, 1000).string(2, roomId).finish() },
    ];
    for (const c of combos) {
      const n = await probe(`ListChatMessagesOfJoinedChatRooms [${c.label}] room=${roomId}`, "/user.v1.ChatService/ListChatMessagesOfJoinedChatRooms", c.body);
      if (n) {
        const msgs = fields(n, 1);
        console.log(`   msgs=${msgs.length} other={${n.fields.filter((f) => f.field !== 1).map((f) => `${f.field}:${typeof f.value === "object" ? "msg" : String(f.value).slice(0, 30)}`).join(", ")}}`);
        if (msgs.length) {
          const first = msgs[0].value as WireNode;
          const last = msgs[msgs.length - 1].value as WireNode;
          console.log("   first msg:", str(first, 3), str(first, 6)?.slice(0, 40));
          console.log("   last  msg:", str(last, 3), str(last, 6)?.slice(0, 40));
          if (process.env.DUMP) console.log(renderWire(first));
        }
      }
    }
  }
}
