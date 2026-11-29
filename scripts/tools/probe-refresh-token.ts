/** 用抓包里的 refresh token 试 RefreshAccessToken */
import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";
import { decodeWire, renderWire } from "../src/wire";

const text = fs.readFileSync("C:/Users/Chilfish/Desktop/tmp/replive.com/[235] response_api.replive.com_message.txt", "utf8");
const body = text.split(/\r?\n\r?\n/).slice(1).join("\n\n");
const star = body.indexOf("*", body.indexOf("eyJhbGciOiJIUzI1NiIsImtpZCI6"));
const rest = body.slice(star + 1);
const refreshToken = rest.slice(1, 1 + rest.charCodeAt(0));
console.log("refresh token:", refreshToken, "len", refreshToken.length);

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));

async function attempt(label: string, w: ProtoWriter, useAuth: boolean) {
  const res = await call("/user.v1.UserService/RefreshAccessToken", {
    auth: useAuth ? auth : { token: "" },
    body: w.finish(),
    method: "POST",
  });
  console.log(`\n[${label}] status=${res.status} ${res.error?.code ?? res.contentType} ${res.bytes.length}B`);
  if (!res.ok) return;
  const node = decodeWire(res.bytes);
  console.log(renderWire(node));
  const jwt = node.fields.find((f) => typeof f.value === "string" && (f.value as string).startsWith("eyJ"))?.value as string | undefined;
  if (jwt) {
    const p = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
    console.log("payload:", p, "expires:", new Date(p.exp * 1000).toISOString());
    fs.writeFileSync(path.join(__dirname, "../data/refresh-result.json"), JSON.stringify({ newToken: jwt }, null, 2));
  }
}

await attempt("f1=refresh (with bearer)", new ProtoWriter().string(1, refreshToken), true);
await attempt("f1=refresh (no bearer)", new ProtoWriter().string(1, refreshToken), false);
