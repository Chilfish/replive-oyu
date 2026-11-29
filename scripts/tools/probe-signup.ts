/** 实测游客注册与 token 结构 */
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";
import { decodeWire, renderWire } from "../src/wire";

const req = new ProtoWriter().string(1, "JP").string(2, "en").finish();
const res = await call("/user.v1.UserService/SignupAsGuest", {
  auth: { token: "" },
  body: req,
  method: "POST",
});
console.log("status", res.status, res.contentType, res.bytes.length);
const node = decodeWire(res.bytes);
console.log(renderWire(node));
