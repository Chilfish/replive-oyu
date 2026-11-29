import * as fs from "node:fs";
import { loadCaptures, parseStartLine } from "../src/capture";

const DIR = "C:/Users/Chilfish/Desktop/tmp/replive.com/restart-app";
for (const c of loadCaptures(DIR)) {
  const auth = c.req.headers.authorization ?? "";
  let info = "";
  if (auth.startsWith("Bearer ")) {
    const p = JSON.parse(Buffer.from(auth.slice(7).split(".")[1], "base64url").toString());
    info = `iat=${p.iat} (${new Date(p.iat * 1000).toISOString()}) sid=${p.rl_sid}`;
  }
  console.log(`#${c.idx} ${parseStartLine(c.req).method} ${parseStartLine(c.req).target?.split("?")[0]} | ${info}`);
}
console.log("\n--- distinct headers of first request ---");
console.log(loadCaptures(DIR)[0].req.headerList);

console.log("\n--- all header names across captures ---");
const names = new Set<string>();
for (const c of loadCaptures(DIR)) for (const [k] of c.req.headerList) names.add(k);
console.log([...names]);
