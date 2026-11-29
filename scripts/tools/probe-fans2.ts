import * as fs from "node:fs";
import * as path from "node:path";
import { rpc, rep, mapUser, str } from "../src/api";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const uid = "844f3a16-4b17-4d6f-93cf-0244c1bacb6a";
const first = await rpc("/user.v1.UserService/ListFollowedUsers", new ProtoWriter().string(1, uid).int(3, 20).finish(), auth);
const token = str(first.node, 2)!;
const firstIds = rep(first.node, 1).map((n) => mapUser(n)?.id);
console.log("page1", firstIds.length, "token", token.slice(0, 30));

for (const f of [2, 4, 5, 6]) {
  const w = new ProtoWriter().string(1, uid).int(3, 20);
  if (f === 2) w.string(2, token);
  if (f === 4) w.bytes(4, Buffer.from(token, "base64"));
  if (f === 5) w.string(5, token);
  if (f === 6) w.string(6, token);
  const r = await rpc("/user.v1.UserService/ListFollowedUsers", w.finish(), auth);
  const ids = rep(r.node, 1).map((n) => mapUser(n)?.id);
  const overlap = ids.filter((x) => firstIds.includes(x)).length;
  console.log(`field ${f}: ${ids.length} users, overlap with page1=${overlap}, next=${(str(r.node, 2) ?? "").slice(0, 20)}`);
}
