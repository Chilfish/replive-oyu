/** 探测是否存在 token 刷新/游客换取接口 */
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";

const token = JSON.parse(await Bun.file(`${__dirname}/../data/token.json`).text()).token;
const candidates = [
  "/user.v1.UserService/RefreshToken",
  "/user.v1.UserService/UserAuthByGuest",
  "/user.v1.UserService/ExchangeGuestToken",
  "/user.v1.UserService/GetAccessToken",
  "/user.v1.AuthService/RefreshToken",
  "/user.v1.UserService/UserAuth",
];
for (const path of candidates) {
  const r = await call(path, { auth: { token }, body: new ProtoWriter().finish(), method: "POST" });
  console.log(path, "->", r.status, r.error?.code ?? r.contentType, r.bytes.length);
  if (r.ok && r.bytes.length && !r.contentType.includes("json")) console.log("   ", Buffer.from(r.bytes).toString("utf8").slice(0, 100));
}
