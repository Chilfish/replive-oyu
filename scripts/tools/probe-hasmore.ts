/** 验证游标遍历到底的行为 */
import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";
import { decodeWire, type WireNode } from "../src/wire";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
function str(n: WireNode, f: number) {
  const x = n.fields.find((v) => v.field === f && typeof v.value === "string");
  return x ? (x.value as string) : "";
}
function num(n: WireNode, f: number) {
  const x = n.fields.find((v) => v.field === f && v.wire === 0);
  return x ? Number(x.value) : undefined;
}

let cursor = "";
let total = 0;
for (let page = 1; page <= 20; page++) {
  const body = new ProtoWriter().int(1, 100).int(5, 1);
  if (cursor) body.string(2, cursor);
  const res = await call("/user.v1.ChatService/ListChatMessagesOfJoinedChatRooms", { auth, body: body.finish(), method: "POST" });
  const node = decodeWire(res.bytes);
  const msgs = node.fields.filter((f) => f.field === 1).map((f) => f.value as WireNode);
  const next = str(node, 3);
  console.log(`page ${page}: msgs=${msgs.length} f2=${num(node, 2)} cursor=${next} same=${next === cursor} total=${total + msgs.length}`);
  total += msgs.length;
  if (!msgs.length || next === cursor || msgs.length < 100) break;
  cursor = next;
  if (page >= 8) break;
}
console.log("total", total);
