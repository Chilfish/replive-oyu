import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const P = "/user.v1.UserService/RefreshAccessToken";

async function probe(label: string, body: Uint8Array, headers: Record<string, string> = {}) {
  const res = await fetch("https://api.replive.com" + P, {
    method: "POST",
    headers: {
      authorization: `Bearer ${auth.token}`,
      "user-agent": auth.userAgent ?? "v4.8.2 sdk_gphone64_x86_64 Android 16",
      accept: "application/json",
      "content-type": "application/proto",
      ...headers,
    },
    body,
  });
  const buf = new Uint8Array(await res.arrayBuffer());
  console.log(`[${label}] -> ${res.status} ${res.headers.get("content-type")} ${buf.length}B :: ${Buffer.from(buf).toString("utf8").replace(/[^\x20-\x7e]/g, "·").slice(0, 140)}`);
}

await probe("empty", new Uint8Array());
await probe("f1=x", new ProtoWriter().string(1, "x").finish());
await probe("f2=x", new ProtoWriter().string(2, "x").finish());
await probe("f5=x", new ProtoWriter().string(5, "x").finish());
await probe("f1+f2", new ProtoWriter().string(1, "x").string(2, "x").finish());
await probe("header x-replive-refresh-token", new Uint8Array(), { "x-replive-refresh-token": "x" });
await probe("no auth, f1=x", new ProtoWriter().string(1, "x").finish(), { authorization: "" });
