import * as fs from "node:fs";

const text = fs.readFileSync("C:/Users/Chilfish/Desktop/tmp/replive.com/[235] response_api.replive.com_message.txt", "utf8");
const body = text.split(/\r?\n\r?\n/).slice(1).join("\n\n");
const i = body.indexOf("eyJhbGciOiJIUzI1NiIsImtpZCI6");
const jwtEnd = body.indexOf(".", body.indexOf(".", body.indexOf(".", i) + 1) + 1) + 44;
console.log("jwt start", i);
// 从 jwt 后找 0x2A 标记
const afterJwt = body.indexOf("*", i);
console.log("star at", afterJwt, JSON.stringify(body.slice(afterJwt, afterJwt + 6)));
const rest = body.slice(afterJwt + 1);
const len = rest.charCodeAt(0);
console.log("declared length byte", len, JSON.stringify(rest[0]));
const token = rest.slice(1, 1 + len);
console.log("token len", token.length);
console.log(JSON.stringify(token));
console.log("after:", JSON.stringify(rest.slice(1 + len, 1 + len + 20)));
