/** 实测 ListChatMessagesOfJoinedChatRooms 的分页语义 */
import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";
import { decodeWire, type WireNode } from "../src/wire";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));

function str(node: WireNode | null, n: number) {
  const f = node?.fields.find((x) => x.field === n && typeof x.value === "string");
  return f ? (f.value as string) : undefined;
}
function num(node: WireNode | null, n: number) {
  const f = node?.fields.find((x) => x.field === n && x.wire === 0);
  return f ? Number(f.value) : undefined;
}
function ts(msg: WireNode) {
  const t = msg.fields.find((f) => f.field === 100)?.value as WireNode | undefined;
  return t ? new Date(Number((t.fields.find((x) => x.field === 1)!.value as bigint)) * 1000).toISOString() : "?";
}

async function probe(label: string, body: Uint8Array) {
  const res = await call("/user.v1.ChatService/ListChatMessagesOfJoinedChatRooms", { auth, body, method: "POST" });
  if (!res.ok || !res.bytes.length || res.contentType.includes("json")) {
    console.log(`[${label}] -> ${res.status} ${res.error?.code ?? res.text.slice(0, 60)}`);
    return null;
  }
  const node = decodeWire(res.bytes);
  const msgs = node.fields.filter((f) => f.field === 1).map((f) => f.value as WireNode);
  const others = node.fields.filter((f) => f.field !== 1).map((f) => `#${f.field}=${typeof f.value === "object" && !(f.value instanceof Uint8Array) ? "msg" : String(f.value)}`);
  console.log(`[${label}] msgs=${msgs.length} ${others.join(" ")}${msgs.length ? ` | ${ts(msgs[0])} → ${ts(msgs[msgs.length - 1])} | rooms=${new Set(msgs.map((m) => str(m, 2))).size}` : ""}`);
  return { node, msgs };
}

const roomId = "d155d9fe-6de3-4fcc-b2af-17eee11e65e4";
const first = await probe("limit20,f5=1", new ProtoWriter().int(1, 20).int(5, 1).finish());
const cursor = first ? str(first.node, 3) : "";
console.log("cursor from response #3 =", cursor);

await probe("limit20,f5=1,cursor@f2", new ProtoWriter().int(1, 20).int(5, 1).string(2, cursor!).finish());
await probe("limit20,f5=1,cursor@f3", new ProtoWriter().int(1, 20).int(5, 1).string(3, cursor!).finish());
await probe("limit20,f5=1,cursor@f4", new ProtoWriter().int(1, 20).int(5, 1).string(4, cursor!).finish());
await probe("limit20,f5=1,room@f3", new ProtoWriter().int(1, 20).int(5, 1).string(3, roomId).finish());
await probe("limit20,f5=1,room@f4", new ProtoWriter().int(1, 20).int(5, 1).string(4, roomId).finish());
await probe("limit20,f5=2", new ProtoWriter().int(1, 20).int(5, 2).finish());
await probe("limit20,f5=0", new ProtoWriter().int(1, 20).int(5, 0).finish());
await probe("limit20", new ProtoWriter().int(1, 20).finish());
await probe("limit20,f6=1", new ProtoWriter().int(1, 20).int(6, 1).finish());
await probe("limit20,f5=1,f7=1", new ProtoWriter().int(1, 20).int(5, 1).int(7, 1).finish());
