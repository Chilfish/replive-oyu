import * as fs from "node:fs";
import * as path from "node:path";
import { api, loadAuth } from "../src/api";

const auth = loadAuth();
const asc = await api.listAllChatMessages(auth, { pageSize: 1000, direction: 0 });
const saved = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/dump/2026-11-29-10-03/chat/messages.json"), "utf8")) as { id: string }[];
const a = new Set(asc.map((m) => m.id));
const b = new Set(saved.map((m) => m.id));
const onlyAsc = [...a].filter((x) => !b.has(x));
const onlyDesc = [...b].filter((x) => !a.has(x));
console.log("direction=0 拉取:", asc.length, "归档:", saved.length);
console.log("正向有、归档没有:", onlyAsc.length, onlyAsc.slice(0, 5));
console.log("归档有、正向没有:", onlyDesc.length, onlyDesc.slice(0, 5));
console.log("最早:", asc[0]?.createdAt, "最新:", asc.at(-1)?.createdAt);
