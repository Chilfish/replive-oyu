/** 校验抓包里的 token 是否还有效（只读请求） */
import { loadCaptures, parseStartLine } from "../src/capture";

const DIR = "C:/Users/Chilfish/Desktop/tmp/replive.com";
const caps = loadCaptures(DIR);
const target = caps.find((c) => /GetUserProfile/.test(parseStartLine(c.req).target ?? "") && c.res.body.length > 100) ?? caps[0];
const auth = target.req.headers.authorization;
const guest = target.req.headers["x-replive-guest-token"];
console.log("sample idx", target.idx, target.req.startLine);

const payload = JSON.parse(Buffer.from(auth.replace(/^Bearer\s+/i, "").split(".")[1], "base64url").toString());
console.log("jwt payload:", payload, "exp:", new Date(payload.exp * 1000).toISOString(), "now:", new Date().toISOString());

const url = `https://api.replive.com${parseStartLine(target.req).target}`;
const res = await fetch(url, {
  headers: {
    authorization: auth,
    "x-replive-guest-token": guest,
    "user-agent": target.req.headers["user-agent"],
    accept: "application/json",
  },
});
console.log("status", res.status, [...res.headers]);
const buf = new Uint8Array(await res.arrayBuffer());
console.log("bytes", buf.length, Buffer.from(buf.subarray(0, 120)).toString("hex"));
console.log(Buffer.from(buf).toString("utf8").slice(0, 300));
