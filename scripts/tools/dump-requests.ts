import { loadCaptures, parseStartLine, extractRequestBody } from "../src/capture";
import { decodeWire, renderWire } from "../src/wire";

const caps = loadCaptures("C:/Users/Chilfish/Desktop/tmp/replive.com");
const seen = new Set<string>();
for (const c of caps) {
  const t = parseStartLine(c.req).target ?? "";
  const p = t.split("?")[0];
  const body = extractRequestBody(c.req);
  const key = p + "|" + (body ? Buffer.from(body).toString("hex") : "");
  if (seen.has(key)) continue;
  seen.add(key);
  if (!/ChatService|MessengerService|CommonService|PaymentService/.test(p)) continue;
  console.log("#####", c.idx, p);
  console.log("req:", body ? renderWire(decodeWire(body)) : "(empty)");
  const rb = c.res.body;
  console.log("res:", rb.length ? Buffer.from(rb.subarray(0, 100)).toString("utf8").replace(/[^ -~\n]/g, "·") : "(empty)");
}
