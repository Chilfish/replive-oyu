import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const candidates = [
  "/user.v1.ChatService/ListChatMessages",
  "/user.v1.ChatService/ListChatMessagesOfChatRoom",
  "/user.v1.ChatService/GetChatMessages",
  "/user.v1.ChatService/ListMessages",
  "/user.v1.ChatService/ListChatRoomMessages",
  "/user.v1.UserService/SearchUsers",
  "/user.v1.UserService/ListUsers",
  "/user.v1.LiveService/ListVideos",
  "/user.v1.MessengerService/ListMessages",
  "/user.v1.MessengerService/ListUserInformationsV2",
];
for (const p of candidates) {
  const r = await call(p, { auth, body: new ProtoWriter().int(1, 10).finish(), method: "POST" });
  console.log(p, "->", r.status, r.error?.code ?? r.contentType, r.bytes.length);
  if (r.ok && !r.contentType.includes("json") && r.bytes.length < 400) console.log("   ", r.text.slice(0, 120));
}
