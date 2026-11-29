import * as fs from "node:fs";
import { loadCaptures, parseStartLine, extractRequestBody } from "../src/capture";
import { decodeWire, renderWire } from "../src/wire";

const caps = loadCaptures("C:/Users/Chilfish/Desktop/tmp/replive.com");
for (const c of caps) {
  const p = parseStartLine(c.req).target ?? "";
  if (!/UserAuthBySNS|SignupAsGuest|GetUserPrivate|ListUserInformations/.test(p)) continue;
  console.log(`\n##### #${c.idx} ${c.req.startLine}`);
  const body = extractRequestBody(c.req);
  console.log("REQ WIRE:", body ? "\n" + renderWire(decodeWire(body)) : "(empty)");
  console.log("REQ RAW:", body ? Buffer.from(body).toString("hex") : "");
  console.log("RES headers:", Object.entries(c.res.headers).filter(([k]) => /auth|token|set-cookie|content-type/.test(k)));
  const rb = c.res.body;
  if (rb.length) {
    try {
      console.log("RES WIRE:\n" + renderWire(decodeWire(rb)));
    } catch {
      console.log("RES TEXT:", Buffer.from(rb).toString("utf8"));
    }
  }
}
