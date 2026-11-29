/** 测试 guest token 能否直接当 Bearer 用 */
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";
import { decodeWire, renderWire } from "../src/wire";

const req = new ProtoWriter().string(1, "JP").string(2, "en").finish();
const signup = await call("/user.v1.UserService/SignupAsGuest", { auth: { token: "" }, body: req, method: "POST" });
const node = decodeWire(signup.bytes);
const userId = node.fields.find((f) => f.field === 1)?.value as string;
const guestToken = node.fields.find((f) => f.field === 2)?.value as string;
console.log("userId", userId);
console.log("guest payload", JSON.parse(Buffer.from(guestToken.split(".")[1], "base64url").toString()));

// 1) guest token 当 Bearer
const r1 = await call("/user.v1.ChatService/ListChatRooms", {
  auth: { token: guestToken },
  body: new ProtoWriter().int(1, 20).finish(),
  method: "POST",
});
console.log("\n[guest as Bearer] status", r1.status, r1.error, r1.bytes.length);

// 2) 不带 Bearer，只带 guest header
const r2 = await call("/user.v1.ChatService/ListChatRooms", {
  auth: { token: "", guestToken },
  body: new ProtoWriter().int(1, 20).finish(),
  method: "POST",
});
console.log("[guest header only] status", r2.status, r2.error, r2.bytes.length);
if (r2.bytes.length && !r2.contentType.includes("json")) console.log(renderWire(decodeWire(r2.bytes)));

// 3) GetUserProfile("me") with guest bearer
const r3 = await call("/user.v1.UserService/GetUserProfile", {
  auth: { token: guestToken },
  body: new ProtoWriter().string(1, "me").finish(),
  method: "POST",
});
console.log("[GetUserProfile me] status", r3.status, r3.error, r3.bytes.length);
if (r3.bytes.length && !r3.contentType.includes("json")) console.log(renderWire(decodeWire(r3.bytes)));
