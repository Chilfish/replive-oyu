import * as fs from "node:fs";
import * as path from "node:path";
import { call } from "../src/connect";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const services = ["UserService", "AuthService", "SessionService", "AccountService", "TokenService"];
const methods = [
  "RefreshToken",
  "Refresh",
  "RefreshUserAuth",
  "RefreshAccessToken",
  "UserAuthByRefreshToken",
  "AuthByRefreshToken",
  "ExchangeRefreshToken",
  "GetAccessToken",
  "IssueToken",
  "IssueAccessToken",
  "RenewToken",
  "SignIn",
  "Login",
  "UserAuth",
  "UserAuthBySNS",
  "SignupAsGuest",
];
for (const svc of services) {
  for (const m of methods) {
    const p = `/user.v1.${svc}/${m}`;
    const r = await call(p, { auth, body: new ProtoWriter().finish(), method: "POST" });
    const tag = r.contentType.includes("json") ? r.error?.code : r.contentType.split(";")[0];
    const interesting = !(r.status === 404 && r.text.trim() === "Not Found");
    console.log(`${interesting ? "**" : "  "} ${p} -> ${r.status} ${tag} ${r.bytes.length}B`);
    if (interesting && r.bytes.length < 300) console.log("     ", r.text.replace(/\n/g, " ").slice(0, 160));
  }
}
