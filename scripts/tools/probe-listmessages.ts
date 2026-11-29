import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";
import { decodeWire, renderWire } from "../src/wire";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const roomId = "d155d9fe-6de3-4fcc-b2af-17eee11e65e4";
const userId = "844f3a16-4b17-4d6f-93cf-0244c1bacb6a";

async function p(path: string, body: ProtoWriter, label: string) {
  const r = await call(path, { auth, body: body.finish(), method: "POST" });
  console.log(`\n[${label}] ${path} -> ${r.status} ${r.error?.code ?? r.contentType} ${r.bytes.length}B`);
  if (r.error) console.log("  msg:", r.error.message);
  else if (r.bytes.length) console.log(renderWire(decodeWire(r.bytes)).split("\n").slice(0, 25).join("\n"));
}

await p("/user.v1.ChatService/ListChatMessages", new ProtoWriter().string(1, roomId), "roomId@f1");
await p("/user.v1.ChatService/ListChatMessages", new ProtoWriter().int(1, 100).string(2, roomId), "limit+roomId@f2");
await p("/user.v1.ChatService/ListChatMessages", new ProtoWriter().string(1, roomId).int(2, 100), "roomId@f1+limit@f2");
await p("/user.v1.UserService/SearchUsers", new ProtoWriter().string(1, "西尾"), "q@f1");
await p("/user.v1.UserService/SearchUsers", new ProtoWriter().string(2, "西尾"), "q@f2");
await p("/user.v1.UserService/SearchUsers", new ProtoWriter().string(1, "西尾").int(2, 20), "q@f1+limit20");
await p("/user.v1.ChatService/ListChatMessages", new ProtoWriter().string(1, userId).string(2, roomId), "userId+roomId");
