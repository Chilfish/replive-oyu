import * as fs from "node:fs";
const text = fs.readFileSync("C:/Users/Chilfish/Desktop/tmp/replive.com/[235] response_api.replive.com_message.txt", "utf8");
const body = text.split(/\r?\n\r?\n/).slice(1).join("\n\n");
const i = body.indexOf("eyJhbGciOiJIUzI1NiIsImtpZCI6");
console.log("jwt at", i, "body len", body.length);
const before = body.slice(Math.max(0, i - 60), i + 30);
console.log("before:", JSON.stringify(before));
const hex = Buffer.from(body.slice(Math.max(0, i - 12), i + 40), "utf8").toString("hex");
console.log("hex:", hex);
console.log("\nhead of body:", JSON.stringify(body.slice(0, 80)));
// 找第二个 JWT（refresh？）
const re = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
let m;
while ((m = re.exec(body))) {
  const payload = JSON.parse(Buffer.from(m[0].split(".")[1], "base64url").toString());
  console.log(`\njwt@${m.index} prefix=${JSON.stringify(body.slice(m.index - 6, m.index))}`);
  console.log(payload);
}
