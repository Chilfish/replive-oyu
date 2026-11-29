/** 从抓包里提取可用的 Bearer / guest token，写入 data/token.json（已 gitignore） */
import * as fs from "node:fs";
import * as path from "node:path";
import { loadCaptures, parseStartLine } from "../src/capture";

const DIR = process.argv[2] ?? "C:/Users/Chilfish/Desktop/tmp/replive.com";
const OUT = path.join(__dirname, "../data/token.json");

const caps = loadCaptures(DIR);
let bearer = "";
let guest = "";
let ua = "";
for (const c of caps) {
  const h = c.req.headers;
  if (h.authorization?.startsWith("Bearer ")) {
    const t = h.authorization.slice(7);
    const payload = JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString());
    // 取最新签发的
    const prev = bearer ? JSON.parse(Buffer.from(bearer.split(".")[1], "base64url").toString()) : null;
    if (!prev || payload.iat > prev.iat) bearer = t;
  }
  if (h["x-replive-guest-token"]) guest = h["x-replive-guest-token"];
  if (h["user-agent"]) ua = h["user-agent"];
}

const payload = bearer ? JSON.parse(Buffer.from(bearer.split(".")[1], "base64url").toString()) : null;
fs.writeFileSync(OUT, JSON.stringify({ token: bearer, guestToken: guest, userAgent: ua }, null, 2));
console.log(`token -> ${OUT}`);
console.log("payload:", payload);
console.log("expires:", payload ? new Date(payload.exp * 1000).toISOString() : "-");

// 同时打印端点中使用到的样例
const sample = caps.find((c) => parseStartLine(c.req).target?.includes("ListChatRooms"));
console.log("sample request headers:", sample?.req.headerList);
