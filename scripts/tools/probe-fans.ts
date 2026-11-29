import * as fs from "node:fs";
import * as path from "node:path";
import { rpc, rep, mapUser, str } from "../src/api";
import { ProtoWriter } from "../src/protowriter";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const uid = "844f3a16-4b17-4d6f-93cf-0244c1bacb6a";

for (const tokenField of [4, 5, 2]) {
  const w = new ProtoWriter().string(1, uid).int(3, 50);
  if (tokenField === 2) w.string(2, "x");
  if (tokenField === 4) w.int(4, 1);
  const { node } = await rpc("/user.v1.UserService/ListFollowedUsers", w.finish(), auth);
  const users = rep(node, 1).map(mapUser);
  console.log(`tokenField=${tokenField} users=${users.length} next=${(str(node, 2) ?? "").slice(0, 40)}`);
}
