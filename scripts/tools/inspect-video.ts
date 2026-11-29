import * as fs from "node:fs";
import * as path from "node:path";
import { rpc } from "../src/api";
import { ProtoWriter } from "../src/protowriter";
import { rep, str, sub } from "../src/api";
import { renderWire } from "../src/wire";

const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const { node } = await rpc("/user.v1.LiveService/ListUserVideosV2", new ProtoWriter().string(1, "fa1337dd-b0f1-4e34-a37e-222fb584703f").int(2, 1).finish(), auth);
const v = rep(node, 1)[0];
console.log(renderWire(v));
console.log("\n=== ListMyOshis");
const r2 = await rpc("/user.v1.UserService/ListMyOshis", new Uint8Array(), auth);
console.log(renderWire(r2.node!).split("\n").slice(0, 30).join("\n"));
console.log("\n=== ListFollowings type=2");
const r3 = await rpc("/user.v1.UserService/ListFollowings", new ProtoWriter().string(1, "me").int(3, 5).int(5, 2).finish(), auth);
console.log(renderWire(r3.node!).split("\n").slice(0, 25).join("\n"));
