import * as fs from "node:fs";
import * as path from "node:path";
import { rpc, rep, mapUser, str } from "../src/api";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const uid = "844f3a16-4b17-4d6f-93cf-0244c1bacb6a";
const first = await rpc("/user.v1.UserService/ListFollowedUsers", new ProtoWriter().string(1, uid).int(3, 20).finish(), auth);
const token = str(first.node, 2)!;
const firstIds = rep(first.node, 1).map((n) => mapUser(n)?.id);
console.log("page1", firstIds.length, firstIds.slice(0, 2));
for (const f of [4, 5, 6, 7]) {
  const w = new ProtoWriter().string(1, uid).int(3, 20).string(f, token);
  try {
    const r = await rpc("/user.v1.UserService/ListFollowedUsers", w.finish(), auth);
    const ids = rep(r.node, 1).map((n) => mapUser(n)?.id);
    const overlap = ids.filter((x) => firstIds.includes(x)).length;
    console.log(`field ${f}: ${ids.length} users, overlap=${overlap}, next=${(str(r.node, 2) ?? "").slice(0, 16)}`);
  } catch (e) {
    console.log(`field ${f}: ${(e as Error).message.slice(0, 80)}`);
  }
}
